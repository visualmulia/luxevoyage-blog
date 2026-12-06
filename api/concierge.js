// KAROONG Cost Concierge — Serverless Grounded RAG & Budget Matcher
// Supports optional DEEPSEEK_API_KEY / GEMINI_API_KEY / OPENAI_API_KEY
// with instant deterministic Cost Breakdown synthesis when no key is set.

const INDEX_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedIndex = null;
let cachedAt = 0;

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 25;
const ipHits = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    ipHits.set(ip, { windowStart: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX;
}

async function loadDossierIndex(req) {
  const now = Date.now();
  if (cachedIndex && now - cachedAt < INDEX_CACHE_TTL_MS) {
    return cachedIndex;
  }

  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const isLocalHost = host && (host.includes('localhost') || host.startsWith('127.0.0.1'));
  const proto = req.headers['x-forwarded-proto'] || (isLocalHost ? 'http' : 'https');

  if (host) {
    try {
      const resp = await fetch(`${proto}://${host}/concierge-index.json`, {
        headers: { Accept: 'application/json' },
      });
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json.dossiers)) {
          cachedIndex = json.dossiers;
          cachedAt = now;
          return cachedIndex;
        }
      }
    } catch {
      // Fallback below if network fetch fails
    }
  }

  return cachedIndex || [];
}

function parseBudgetUsd(query) {
  const m = query.match(/(?:\$|usd\s*)?(\d{1,3}(?:[,\s]\d{3})+|\d+(?:\.\d+)?)\s*(k|m|million|thousand)?/i);
  if (!m) return null;
  let num = parseFloat(m[1].replace(/[,\s]/g, ''));
  if (Number.isNaN(num)) return null;
  const unit = (m[2] || '').toLowerCase();
  if (unit === 'k' || unit === 'thousand') num *= 1000;
  if (unit === 'm' || unit === 'million') num *= 1000000;
  // Ignore tiny numbers like "12 guests" or "3 nights" unless explicitly prefixed with $
  if (!query.includes('$') && !unit && num < 1000) return null;
  return num;
}

function scoreDossier(dossier, query) {
  const q = query.toLowerCase();
  const terms = q
    .replace(/[^a-z0-9$\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with', 'how', 'much', 'what', 'can', 'does', 'cost', 'trip', 'luxury', 'package', 'where', 'have', 'budget'].includes(w));

  const title = (dossier.title || '').toLowerCase();
  const desc = (dossier.description || '').toLowerCase();
  const tags = (dossier.tags || []).join(' ').toLowerCase();
  const cbText = `${dossier.costBreakdown?.baseRate || ''} ${dossier.costBreakdown?.inclusions || ''} ${dossier.costBreakdown?.additionalCosts || ''}`.toLowerCase();
  const body = (dossier.excerpt || '').toLowerCase();

  let score = 0;

  for (const term of terms) {
    if (title.includes(term)) score += 8;
    if (tags.includes(term)) score += 5;
    if (desc.includes(term)) score += 4;
    if (cbText.includes(term)) score += 4;
    if (body.includes(term)) score += 2;
  }

  // Domain intent boosts
  const intentRules = [
    { re: /island|bawah|elang|necker|resort|buyout|villa|atoll/, boostRe: /island|buyout|bawah|necker|elang|resort/ },
    { re: /yacht|superyacht|boat|apa|bvi|catamaran|sail|mediterranean|caribbean|tip|gratuity/, boostRe: /yacht|apa|bvi|superyacht|charter/ },
    { re: /train|rail|orient express|belmond|vsoe|cabin|suite|bathroom|shower|paris|venice/, boostRe: /orient-express|train|rail|cabin/ },
    { re: /jet|flight|aviation|plane|empty leg|first class|seaplane|transfer/, boostRe: /jet|flight|aviation|seaplane|transfer/ },
    { re: /12 guests|group|family|party/, boostRe: /12-guest|family|island-vs-superyacht|buyout/ },
  ];

  for (const rule of intentRules) {
    if (rule.re.test(q) && rule.boostRe.test(`${dossier.slug} ${title} ${tags}`)) {
      score += 6;
    }
  }

  // Budget matching boost
  const budget = parseBudgetUsd(query);
  if (budget !== null) {
    if (budget <= 20000) {
      if (/orient-express|cabin|empty-leg|bvi/.test(`${dossier.slug} ${title}`)) score += 7;
    } else if (budget <= 120000) {
      if (/18000|bvi|jet|hotel-buyout|all-inclusive|apa/.test(`${dossier.slug} ${title}`)) score += 7;
    } else if (budget <= 350000) {
      if (/private-island-vs-superyacht|superyacht-charter-cost|entire-private-island|hotel-buyout/.test(dossier.slug)) score += 8;
    } else {
      if (/necker-island|entire-private-island|superyacht-charter-cost/.test(dossier.slug)) score += 8;
    }
  }

  return score;
}

function selectTopDossiers(dossiers, query, limit = 3) {
  const scored = dossiers
    .map((d) => ({ dossier: d, score: scoreDossier(d, query) }))
    .sort((a, b) => b.score - a.score);

  const positive = scored.filter((item) => item.score > 0).slice(0, limit).map((item) => item.dossier);
  if (positive.length > 0) return positive;

  // Fallback to cornerstone comparative dossiers if query is broad (e.g. "help me plan")
  const fallbackSlugs = [
    'private-island-vs-superyacht-for-12-guests-what-are-you-paying-for',
    'what-an-18000-a-night-private-island-in-indonesia-actually-includes',
    'superyacht-charter-cost-what-the-weekly-rate-includes-and-costs-extra',
  ];
  const picks = fallbackSlugs
    .map((slug) => dossiers.find((d) => d.slug === slug))
    .filter(Boolean);

  return picks.length > 0 ? picks : dossiers.slice(0, limit);
}

function buildGroundedFallbackReply(query, matched) {
  const budget = parseBudgetUsd(query);
  const top = matched[0];
  const second = matched[1];

  if (!top) {
    return "Our archive covers audited pricing for private island buyouts, superyacht charters, the Venice Simplon-Orient-Express, and private aviation. Try asking about a specific budget (such as $100,000) or experience.";
  }

  const parts = [];
  if (budget !== null) {
    const formattedBudget = `$${Math.round(budget).toLocaleString('en-US')}`;
    parts.push(`Based on KAROONG's verified rate audits for a **${formattedBudget}** budget, here is how your capital aligns across our documented options:`);
  } else {
    parts.push(`Based on KAROONG's verified financial dossiers, here are the most relevant cost benchmarks:`);
  }

  matched.slice(0, 3).forEach((d) => {
    const rate = d.costBreakdown?.baseRate || 'Rate on request';
    const extra = d.costBreakdown?.additionalCosts ? ` Note extras: ${d.costBreakdown.additionalCosts}` : '';
    parts.push(`• **${d.title}** — **${rate}.**${extra}`);
  });

  if (second) {
    parts.push(`Open any dossier card below to examine the line-by-line table, verified operator terms, and tax breakdown.`);
  } else {
    parts.push(`Open the dossier card below for the full line-by-line calculation and official operator sources.`);
  }

  return parts.join('\n\n');
}

async function queryLLM(query, history, matched) {
  const deepseekKey = process.env.DEEPSEEK_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!deepseekKey && !openaiKey && !geminiKey) {
    return null;
  }

  const contextBlock = matched
    .map((d, idx) => {
      return [
        `[Dossier ${idx + 1}] ${d.title}`,
        `URL: /blog/${d.slug}`,
        `Base Rate: ${d.costBreakdown?.baseRate || 'N/A'}`,
        `Inclusions: ${d.costBreakdown?.inclusions || 'N/A'}`,
        `Mandatory/Extra Costs: ${d.costBreakdown?.additionalCosts || 'N/A'}`,
        `Source: ${d.costBreakdown?.source || 'KAROONG'}`,
        `Key Facts: ${d.excerpt || d.description}`,
      ].join('\n');
    })
    .join('\n\n---\n\n');

  const systemPrompt = [
    'You are the KAROONG Cost Concierge—an authoritative, concise financial advisor for ultra-luxury travel.',
    'Answer strictly in US English using ONLY the verified facts, numbers, and conditions in the KAROONG Dossiers below.',
    'Do NOT invent unverified prices, percentages, or operators. If a figure is not in the context, say it is not confirmed in our archive.',
    'Keep responses crisp (2-4 concise sentences or 2-3 short bullet points) and explicitly invite the reader to click the recommended dossier card(s) below for the full audit table.',
    '',
    'VERIFIED KAROONG DOSSIERS:',
    contextBlock,
  ].join('\n');

  const cleanHistory = Array.isArray(history)
    ? history
        .slice(-4)
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string')
        .map((h) => ({ role: h.role, content: h.content.slice(0, 400) }))
    : [];

  if (deepseekKey || openaiKey) {
    const apiKey = deepseekKey || openaiKey;
    const endpoint = deepseekKey
      ? 'https://api.deepseek.com/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';
    const model = deepseekKey ? 'deepseek-chat' : 'gpt-4o-mini';

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 350,
        messages: [
          { role: 'system', content: systemPrompt },
          ...cleanHistory,
          { role: 'user', content: query },
        ],
      }),
    });

    if (resp.ok) {
      const data = await resp.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (text) return text;
    }
  }

  if (geminiKey) {
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const resp = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: query }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 350 },
      }),
    });

    if (resp.ok) {
      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) return text;
    }
  }

  return null;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const clientIp = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
    .toString()
    .split(',')[0]
    .trim();

  if (isRateLimited(clientIp)) {
    res.status(429).json({ error: 'Too many requests. Please pause a moment before asking again.' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const query = typeof body?.message === 'string' ? body.message.trim().slice(0, 500) : '';
  if (!query) {
    res.status(400).json({ error: 'Please enter a question about luxury travel costs or experiences.' });
    return;
  }

  const dossiers = await loadDossierIndex(req);
  const matched = selectTopDossiers(dossiers, query, 3);

  let reply = null;
  let mode = 'grounded-index';

  try {
    const aiReply = await queryLLM(query, body?.history, matched);
    if (aiReply) {
      reply = aiReply;
      mode = 'ai-rag';
    }
  } catch {
    // Fall through gracefully to deterministic grounded mode
  }

  if (!reply) {
    reply = buildGroundedFallbackReply(query, matched);
  }

  const recommendations = matched.map((d) => ({
    slug: d.slug,
    title: d.title,
    tag: (d.tags && d.tags[0]) || 'DOSSIER',
    baseRate: d.costBreakdown?.baseRate || '',
  }));

  res.status(200).json({
    reply,
    recommendations,
    mode,
  });
}

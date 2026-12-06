#!/usr/bin/env node
/**
 * KAROONG IndexNow Auto-Notifier
 *
 * Submits updated/new URLs on https://www.karoong.com to IndexNow
 * (Microsoft Bing, Yandex, Naver, Seznam) after Vercel deployment is live.
 *
 * Usage:
 *   node scripts/submit-indexnow.mjs --slug <slug> [--wait]
 *   node scripts/submit-indexnow.mjs --all
 */

import fs from 'node:fs';
import path from 'node:path';

const HOST = 'www.karoong.com';
const SITE_ORIGIN = `https://${HOST}`;
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const PUBLIC_DIR = path.join(process.cwd(), 'public');
const SITEMAP_FILE = path.join(process.cwd(), 'dist', 'sitemap-0.xml');

function getFlagValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].trim();
  }
  return '';
}

function resolveIndexNowKey() {
  if (process.env.INDEXNOW_KEY && /^[a-f0-9]{8,128}$/i.test(process.env.INDEXNOW_KEY.trim())) {
    return process.env.INDEXNOW_KEY.trim();
  }
  if (!fs.existsSync(PUBLIC_DIR)) {
    throw new Error('public/ directory not found.');
  }
  const keyFile = fs
    .readdirSync(PUBLIC_DIR)
    .find((name) => /^[a-f0-9]{16,64}\.txt$/i.test(name));
  if (!keyFile) {
    throw new Error('No IndexNow key file (<hex>.txt) found in public/.');
  }
  return fs.readFileSync(path.join(PUBLIC_DIR, keyFile), 'utf8').trim();
}

function collectAllUrlsFromSitemap() {
  if (!fs.existsSync(SITEMAP_FILE)) {
    throw new Error('dist/sitemap-0.xml not found. Run `npm run build` first.');
  }
  const xml = fs.readFileSync(SITEMAP_FILE, 'utf8');
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  return [...new Set(urls)];
}

async function waitForLiveUrl(targetUrl, maxAttempts = 12, delayMs = 10000) {
  console.log(`[IndexNow] Waiting for ${targetUrl} to go live on Vercel...`);
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const resp = await fetch(targetUrl, { method: 'HEAD' });
      if (resp.ok) {
        console.log(`[IndexNow] Live confirmed (HTTP ${resp.status}) on attempt ${attempt}.`);
        return true;
      }
      console.log(`[IndexNow] Attempt ${attempt}/${maxAttempts}: HTTP ${resp.status}, retrying in ${delayMs / 1000}s...`);
    } catch (err) {
      console.log(`[IndexNow] Attempt ${attempt}/${maxAttempts}: ${err.message}, retrying...`);
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  console.warn(`[IndexNow] Timed out waiting for HTTP 200 on ${targetUrl}; proceeding with ping anyway.`);
  return false;
}

async function main() {
  const isAll = process.argv.includes('--all');
  const shouldWait = process.argv.includes('--wait');
  const slug = getFlagValue('--slug');

  const key = resolveIndexNowKey();
  const keyLocation = `${SITE_ORIGIN}/${key}.txt`;

  let urlList = [];
  if (isAll) {
    urlList = collectAllUrlsFromSitemap();
  } else if (slug) {
    const cleanSlug = slug.replace(/^\/+|\/+$/g, '');
    const postUrl = `${SITE_ORIGIN}/blog/${cleanSlug}/`;
    if (shouldWait) {
      await waitForLiveUrl(postUrl);
    }
    urlList = [postUrl, `${SITE_ORIGIN}/`, `${SITE_ORIGIN}/sitemap/`];
  } else {
    console.log('[IndexNow] No --slug or --all specified. Nothing to submit.');
    return;
  }

  if (urlList.length === 0) {
    console.log('[IndexNow] URL list is empty. Skipping.');
    return;
  }

  const payload = {
    host: HOST,
    key,
    keyLocation,
    urlList,
  };

  console.log(`[IndexNow] Submitting ${urlList.length} URL(s) to ${INDEXNOW_ENDPOINT}...`);
  const resp = await fetch(INDEXNOW_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });

  const respText = await resp.text();
  if (resp.status === 200 || resp.status === 202) {
    console.log(`[IndexNow] Success! HTTP ${resp.status} (${respText || 'Accepted'})`);
  } else {
    console.warn(`[IndexNow] Non-success response: HTTP ${resp.status} — ${respText}`);
  }
}

main().catch((err) => {
  console.warn(`[IndexNow] Warning: ${err.message}`);
});

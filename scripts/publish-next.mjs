#!/usr/bin/env node
/**
 * KAROONG Scheduled Queue Publisher
 *
 * Pops the next pre-audited Markdown dossier from `content_queue/`,
 * updates its frontmatter `date` to today's publish date (YYYY-MM-DD),
 * strips any leading queue order prefix (e.g., `003-` or `03-`),
 * moves it into `src/content/blog/`, logs the release to
 * `content_queue/publish_history.csv`, and emits GitHub Actions
 * outputs (`remaining_count`, `alert_level`) for low-stock/empty alerts.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const QUEUE_DIR = path.join(ROOT, 'content_queue');
const BLOG_DIR = path.join(ROOT, 'src', 'content', 'blog');
const HISTORY_FILE = path.join(QUEUE_DIR, 'publish_history.csv');
const LOW_STOCK_THRESHOLD = 2;

const isDryRun = process.argv.includes('--dry-run');

function getPublishDate() {
  if (process.env.PUBLISH_DATE && /^\d{4}-\d{2}-\d{2}$/.test(process.env.PUBLISH_DATE)) {
    return process.env.PUBLISH_DATE;
  }
  return new Date().toISOString().slice(0, 10);
}

function listQueuedFiles() {
  if (!fs.existsSync(QUEUE_DIR)) {
    return [];
  }
  return fs
    .readdirSync(QUEUE_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => name.endsWith('.md') && name.toLowerCase() !== 'readme.md')
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

function extractFrontmatterAndBody(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    throw new Error('Invalid Markdown file: missing YAML frontmatter block.');
  }
  return { frontmatter: match[1], body: match[2] };
}

function extractTitle(frontmatter) {
  const m = frontmatter.match(/^title:\s*(.+)$/m);
  if (!m) return 'Untitled Dossier';
  return m[1].trim().replace(/^["']|["']$/g, '');
}

function updateFrontmatter(frontmatter, publishDate) {
  let updated = frontmatter;

  if (/^date:\s*.+$/m.test(updated)) {
    updated = updated.replace(/^date:\s*.+$/m, `date: "${publishDate}"`);
  } else {
    updated = `${updated}\ndate: "${publishDate}"`;
  }

  if (/^draft:\s*true\s*$/m.test(updated)) {
    updated = updated.replace(/^draft:\s*true\s*$/m, 'draft: false');
  }

  return updated;
}

function toTargetSlugFilename(queueFilename) {
  const clean = queueFilename.replace(/^\d+[-_]+/, '');
  if (!clean || !clean.endsWith('.md')) {
    return queueFilename;
  }
  return clean;
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function writeGitHubOutputs(outputs) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const lines = Object.entries(outputs).map(([key, value]) => {
    const clean = String(value ?? '').replace(/\r?\n/g, ' ');
    return `${key}=${clean}`;
  });
  fs.appendFileSync(outputPath, lines.join('\n') + '\n', 'utf8');
}

function getAlertLevel(remainingCount) {
  if (remainingCount <= 0) return 'empty';
  if (remainingCount <= LOW_STOCK_THRESHOLD) return 'low';
  return 'ok';
}

function main() {
  const queued = listQueuedFiles();
  if (queued.length === 0) {
    console.log('[KAROONG Queue] ALERT: No queued dossiers found in content_queue/. Queue is EMPTY.');
    writeGitHubOutputs({
      published_slug: '',
      published_title: '',
      remaining_count: 0,
      alert_level: 'empty',
    });
    return;
  }

  const nextFile = queued[0];
  const sourcePath = path.join(QUEUE_DIR, nextFile);
  const targetFilename = toTargetSlugFilename(nextFile);
  const targetSlug = targetFilename.replace(/\.md$/, '');
  const targetPath = path.join(BLOG_DIR, targetFilename);
  const publishDate = getPublishDate();

  if (fs.existsSync(targetPath)) {
    throw new Error(`Target post already exists at src/content/blog/${targetFilename}. Aborting to prevent overwrite.`);
  }

  const rawContent = fs.readFileSync(sourcePath, 'utf8');
  const { frontmatter, body } = extractFrontmatterAndBody(rawContent);
  const title = extractTitle(frontmatter);
  const updatedFrontmatter = updateFrontmatter(frontmatter, publishDate);
  const finalContent = `---\n${updatedFrontmatter}\n---\n${body}`;
  const remainingCount = queued.length - 1;
  const alertLevel = getAlertLevel(remainingCount);

  console.log(`[KAROONG Queue] Next dossier: ${nextFile}`);
  console.log(`[KAROONG Queue] Target slug : /blog/${targetSlug}`);
  console.log(`[KAROONG Queue] Publish date: ${publishDate}`);
  console.log(`[KAROONG Queue] Title       : ${title}`);
  console.log(`[KAROONG Queue] Remaining   : ${remainingCount} dossier(s) after release (alert: ${alertLevel})`);

  writeGitHubOutputs({
    published_slug: targetSlug,
    published_title: title,
    remaining_count: remainingCount,
    alert_level: alertLevel,
  });

  if (isDryRun) {
    console.log('[KAROONG Queue] Dry run enabled. No files modified.');
    return;
  }

  fs.mkdirSync(BLOG_DIR, { recursive: true });
  fs.writeFileSync(targetPath, finalContent, 'utf8');
  fs.unlinkSync(sourcePath);

  if (!fs.existsSync(HISTORY_FILE)) {
    fs.writeFileSync(HISTORY_FILE, 'published_at_utc,publish_date,queue_file,slug,title\n', 'utf8');
  }
  const timestamp = new Date().toISOString();
  const csvRow = [timestamp, publishDate, nextFile, targetSlug, title].map(csvEscape).join(',') + '\n';
  fs.appendFileSync(HISTORY_FILE, csvRow, 'utf8');

  console.log(`[KAROONG Queue] Successfully moved ${nextFile} -> src/content/blog/${targetFilename}`);
}

main();

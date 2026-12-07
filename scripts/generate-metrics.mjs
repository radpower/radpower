#!/usr/bin/env node
// Self-hosted GitHub Profile Metrics SVG + Latest Activity Updater for @radpower
// Zero external dependencies (Node 20+ native fetch).

import fs from 'node:fs';
import path from 'node:path';

const USER = process.env.GITHUB_USER || 'radpower';
const TOKEN = process.env.GITHUB_TOKEN || '';
const OUT_SVG = process.env.OUT_SVG || 'dist/metrics-live.svg';
const README_PATH = process.env.README_PATH || '';

const headers = {
  'Accept': 'application/vnd.github+json',
  'User-Agent': 'radpower-profile-metrics'
};
if (TOKEN) headers['Authorization'] = `Bearer ${TOKEN}`;

async function gh(endpoint) {
  const res = await fetch(`https://api.github.com/${endpoint}`, { headers });
  if (!res.ok) throw new Error(`GitHub API ${endpoint}: ${res.status}`);
  return res.json();
}

const LANG_COLORS = {
  TypeScript: '#38BDF8',
  Rust: '#F97316',
  JavaScript: '#FACC15',
  CSS: '#A78BFA',
  HTML: '#34D399',
  PowerShell: '#60A5FA',
  Python: '#22D3EE',
  'C++': '#EC4899',
  C: '#94A3B8',
  Java: '#FB923C',
  OCaml: '#F59E0B',
};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

(async () => {
  const [user, repos, events] = await Promise.all([
    gh(`users/${USER}`),
    gh(`users/${USER}/repos?per_page=100&type=owner&sort=updated`),
    gh(`users/${USER}/events/public?per_page=15`),
  ]);

  const publicRepos = repos.filter(r => !r.fork && !r.private);
  const totalStars = publicRepos.reduce((acc, r) => acc + (r.stargazerCount || r.stargazers_count || 0), 0);

  // Aggregate real language bytes across all public non-fork repos
  const langBytes = {};
  for (const r of publicRepos) {
    if (r.name === USER) continue;
    try {
      const langs = await gh(`repos/${USER}/${r.name}/languages`);
      for (const [k, v] of Object.entries(langs)) {
        langBytes[k] = (langBytes[k] || 0) + v;
      }
    } catch {}
  }

  const totalBytes = Object.values(langBytes).reduce((a, b) => a + b, 0) || 1;
  const topLangs = Object.entries(langBytes)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, bytes]) => ({
      name,
      pct: Math.round((bytes / totalBytes) * 1000) / 10,
      color: LANG_COLORS[name] || '#8B5CF6',
    }));

  // Latest release of ZeroNoise (or any repo)
  let latestRelease = 'v2.1.1';
  try {
    const rel = await gh(`repos/${USER}/ZeroNoise/releases/latest`);
    if (rel && rel.tag_name) latestRelease = rel.tag_name;
  } catch {}

  const updatedDate = new Date().toISOString().slice(0, 10);

  // Build language stacked bar segments (total width = 620px)
  let barX = 28;
  const barTotalW = 620;
  let barRects = '';
  let legendItems = '';
  let legX = 28;

  topLangs.forEach((l, idx) => {
    const w = Math.max(8, Math.round((l.pct / 100) * barTotalW));
    const clampedW = idx === topLangs.length - 1 ? Math.max(8, (28 + barTotalW) - barX) : w;
    barRects += `<rect x="${barX}" y="92" width="${clampedW}" height="10" rx="4" fill="${l.color}"/>`;
    barX += clampedW + 4;

    legendItems += `<circle cx="${legX + 5}" cy="126" r="4" fill="${l.color}"/>` +
      `<text x="${legX + 15}" y="130" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" fill="#CBD5E1">${esc(l.name)} ${l.pct}%</text>`;
    legX += (l.name.length * 7.2) + 66;
  });

  const svg = `<svg width="1180" height="156" viewBox="0 0 1180 156" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Live GitHub Metrics for @${USER}">
  <defs>
    <linearGradient id="m-bg" x1="0" y1="0" x2="1180" y2="156" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#08090F"/>
      <stop offset="100%" stop-color="#0D111C"/>
    </linearGradient>
    <linearGradient id="m-border" x1="0" y1="0" x2="1180" y2="156" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#8B5CF6" stop-opacity="0.45"/>
      <stop offset="50%" stop-color="#27272A" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="#22D3EE" stop-opacity="0.45"/>
    </linearGradient>
    <clipPath id="m-clip"><rect x="1" y="1" width="1178" height="154" rx="18"/></clipPath>
  </defs>
  <g clip-path="url(#m-clip)">
    <rect width="1180" height="156" fill="url(#m-bg)"/>

    <!-- Left: Real Language Breakdown -->
    <circle cx="33" cy="30" r="3.5" fill="#22D3EE">
      <animate attributeName="opacity" values="1;0.3;1" dur="2.2s" repeatCount="indefinite"/>
    </circle>
    <text x="45" y="34" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" letter-spacing="1.1" fill="#94A3B8">LIVE CODEBASE BREAKDOWN · AUTO-UPDATED ${updatedDate}</text>

    <text x="28" y="72" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" font-size="20" font-weight="650" fill="#F8FAFC">Most Used Languages Across Public Projects</text>

    <rect x="28" y="92" width="636" height="10" rx="5" fill="#181C2A"/>
    ${barRects}
    ${legendItems}

    <!-- Divider -->
    <line x1="704" y1="24" x2="704" y2="132" stroke="#27272A" stroke-width="1"/>

    <!-- Right: 3 Live Stat Tiles -->
    <rect x="732" y="32" width="132" height="92" rx="12" fill="#101422" stroke="#8B5CF6" stroke-opacity="0.4" stroke-width="1"/>
    <text x="748" y="58" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="9.5" fill="#A78BFA">PUBLIC REPOS</text>
    <text x="748" y="98" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" font-size="30" font-weight="700" fill="#FAFAFA">${publicRepos.length}</text>

    <rect x="880" y="32" width="132" height="92" rx="12" fill="#101422" stroke="#10B981" stroke-opacity="0.4" stroke-width="1"/>
    <text x="896" y="58" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="9.5" fill="#34D399">ZERONOISE</text>
    <text x="896" y="98" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" font-size="26" font-weight="700" fill="#FAFAFA">${esc(latestRelease)}</text>

    <rect x="1028" y="32" width="124" height="92" rx="12" fill="#101422" stroke="#22D3EE" stroke-opacity="0.4" stroke-width="1"/>
    <text x="1044" y="58" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="9.5" fill="#22D3EE">TOP STACK</text>
    <text x="1044" y="96" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" font-size="22" font-weight="700" fill="#FAFAFA">TS · Rust</text>
  </g>
  <rect x="1" y="1" width="1178" height="154" rx="18" stroke="url(#m-border)" stroke-width="1.2"/>
</svg>`;

  fs.mkdirSync(path.dirname(OUT_SVG), { recursive: true });
  fs.writeFileSync(OUT_SVG, svg, 'utf8');
  console.log(`Generated ${OUT_SVG} (${topLangs.map(l => `${l.name} ${l.pct}%`).join(', ')})`);

  // Optionally update <!-- ACTIVITY:START --> ... <!-- ACTIVITY:END --> in README.md
  if (README_PATH && fs.existsSync(README_PATH)) {
    const seen = new Set();
    const lines = [];
    for (const ev of events) {
      const repo = ev.repo?.name;
      if (!repo || repo === `${USER}/${USER}`) continue;
      const shortRepo = repo.replace(`${USER}/`, '');
      const date = (ev.created_at || '').slice(0, 10);
      let entry = null;
      if (ev.type === 'ReleaseEvent' && ev.payload?.release?.tag_name) {
        const tag = ev.payload.release.tag_name;
        entry = `- **${date}** · Released [\`${shortRepo} ${tag}\`](https://github.com/${repo}/releases/tag/${tag})`;
      } else if (ev.type === 'PushEvent') {
        const msg = ev.payload?.commits?.[0]?.message?.split('\n')[0];
        entry = msg
          ? `- **${date}** · Pushed to [\`${shortRepo}\`](https://github.com/${repo}) — ${msg.slice(0, 72)}`
          : `- **${date}** · Updated [\`${shortRepo}\`](https://github.com/${repo})`;
      } else if (ev.type === 'CreateEvent' && ev.payload?.ref_type === 'repository') {
        entry = `- **${date}** · Created repository [\`${shortRepo}\`](https://github.com/${repo})`;
      }
      if (entry && !seen.has(shortRepo + date)) {
        seen.add(shortRepo + date);
        lines.push(entry);
      }
      if (lines.length >= 5) break;
    }

    if (lines.length > 0) {
      let md = fs.readFileSync(README_PATH, 'utf8');
      const block = `<!-- ACTIVITY:START -->\n${lines.join('\n')}\n<!-- ACTIVITY:END -->`;
      md = md.replace(/<!-- ACTIVITY:START -->[\s\S]*?<!-- ACTIVITY:END -->/, block);
      fs.writeFileSync(README_PATH, md, 'utf8');
      console.log(`Updated README activity feed (${lines.length} entries)`);
    }
  }
})();

// Builds Aurum.html: one self-contained, offline file.
// Inlines src/styles.css and src/js/*.js (in name order), then locks the page down with a
// Content-Security-Policy that pins the exact script and style by SHA-256 hash and forbids
// every network request.
//
//   node build.mjs          build once
//   node build.mjs --watch  rebuild on change

import { readFileSync, writeFileSync, readdirSync, watch } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('.', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const sha = s => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;

function build() {
  const files = readdirSync(new URL('src/js/', root)).filter(f => f.endsWith('.js')).sort();
  const js = files.map(f => `// ── ${f}\n${read(`src/js/${f}`).replace(/^'use strict';\s*/, '')}`).join('\n');
  const script = `\n(() => {\n'use strict';\n${js}\n})();\n`;
  const style = `\n${read('src/styles.css')}\n`;
  if (/<\/script/i.test(script) || /<\/style/i.test(style)) throw new Error('Closing tag inside inline code');

  const csp = [
    "default-src 'none'",
    `script-src ${sha(script)}`,
    `style-src ${sha(style)}`,
    'img-src data:',
    "connect-src 'none'",
    "font-src 'none'",
    "media-src 'none'",
    "object-src 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "manifest-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');

  const html = read('src/index.html')
    .replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${csp}">`)
    .replace('/*STYLE*/', () => style)
    .replace('/*SCRIPT*/', () => script);

  writeFileSync(new URL('Aurum.html', root), html);
  console.log(`Built Aurum.html (${(html.length / 1024).toFixed(1)} KB, ${files.length} modules)`);
}

build();

if (process.argv.includes('--watch')) {
  let t;
  watch(new URL('src/', root), { recursive: true }, () => {
    clearTimeout(t);
    t = setTimeout(() => { try { build(); } catch (e) { console.error(e.message); } }, 80);
  });
  console.log('Watching src/ …');
}

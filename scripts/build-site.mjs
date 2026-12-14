// Adds the documentation to the GitHub Pages site in dist/. Runs after `vite build`, which puts the
// app at the site root.
//  - every Markdown file (README, docs) is rendered to HTML
//  - schemas, fixtures, the reference script and golden STL files are copied for download
//  - prototype/ redirects to the app, so old links keep working
// All links are relative, so the site works at / locally and at /Pyram3Ds/ on Pages.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');

if (!existsSync(join(out, 'index.html'))) throw new Error('dist/index.html missing: run `vite build` first');

const toPosix = (p) => p.split(sep).join('/');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

function render(markdown) {
  const seen = new Map();
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        let id = slugify(inner);
        const n = seen.get(id) ?? 0;
        seen.set(id, n + 1);
        if (n) id = `${id}-${n}`;
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true">#</a>${inner}</h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        const external = /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//');
        if (!external) href = href.replace(/\.md(?=#|$)/i, '.html');
        const t = title ? ` title="${title}"` : '';
        return `<a href="${href}"${t}>${text}</a>`;
      },
    },
  });
  return marked
    .parse(markdown)
    .replaceAll('<table>', '<div class="table-wrap"><table>')
    .replaceAll('</table>', '</table></div>');
}

function page({ title, body, depth }) {
  const up = '../'.repeat(depth);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title === 'Pyram3D' ? 'Pyram3D' : `${title} · Pyram3D`}</title>
  <link rel="stylesheet" href="${up}style.css">
</head>
<body>
  <header class="site-nav">
    <a class="home" href="${up}docs/index.html">Pyram3D</a>
    <a href="${up || './'}">App</a>
    <a href="${up}docs/index.html#documents">Documents</a>
    <a href="${up}README.html#change-log">Change log</a>
  </header>
  <main class="doc">
${body}
  </main>
</body>
</html>
`;
}

let pages = 0;
let files = 0;
const sources = [join(root, 'README.md'), ...walk(join(root, 'docs'))];

for (const src of sources) {
  const rel = toPosix(relative(root, src));
  const dest = join(out, rel);
  mkdirSync(dirname(dest), { recursive: true });

  if (rel.endsWith('.md')) {
    const md = readFileSync(src, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
    const title = (md.match(/^#\s+(.+)$/m)?.[1] ?? 'Pyram3D').trim();
    const depth = rel.split('/').length - 1;
    writeFileSync(dest.replace(/\.md$/, '.html'), page({ title, body: render(md), depth }));
    pages++;
  } else {
    cpSync(src, dest);
    files++;
  }
}

cpSync(join(root, 'scripts', 'site.css'), join(out, 'style.css'));
mkdirSync(join(out, 'prototype'), { recursive: true });
writeFileSync(join(out, 'prototype', 'index.html'), `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Pyram3D</title>
  <meta http-equiv="refresh" content="0; url=../">
  <link rel="canonical" href="../">
  <script>location.replace("../" + location.search + location.hash);</script>
</head>
<body>
  <p><a href="../">Open Pyram3D</a></p>
</body>
</html>
`);

console.log(`Built dist/: ${pages} pages rendered, ${files} files copied.`);

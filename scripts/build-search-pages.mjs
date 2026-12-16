import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const site = new URL(process.env.SITE_URL || 'https://dxdnsxsty.github.io/DSVisualization/');
if (!site.pathname.endsWith('/')) site.pathname += '/';
const { outputFiles } = await build({
  entryPoints: ['src/algorithms/registry.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
});
const { algorithms } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const template = await readFile('dist/index.html', 'utf8');
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const path = a => 'algo/' + a.slug + '/';
const links = algorithms.map(a => '<li><a href="./' + path(a) + '">' + escape(a.title) + '</a></li>').join('\n');
const urls = [site.href];
const canonical = url => '<link rel="canonical" href="' + escape(url) + '" />';
const home = template.replace('</head>', canonical(site.href) + '</head>')
  .replace('<div id="root"></div>', '<div id="root" data-site="./"><main class="page"><h1>DS·Visual 数据结构与算法可视化</h1><ul>' + links + '</ul></main></div>');
await writeFile('dist/index.html', home);

for (const a of algorithms) {
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(a.slug)) throw new Error(a.slug);
  const dir = 'dist/' + path(a);
  const url = new URL(path(a), site).href;
  urls.push(url);
  const title = escape(a.title);
  const summary = escape(a.summary);
  const sections = a.doc.map(section =>
    '<h2>' + escape(section.heading) + '</h2><p>' + escape(section.body ?? '') + '</p>'
  ).join('\n');
  const content = '<div id="root" data-site="../../../" data-algorithm="' + a.slug + '">' +
    '<main class="page"><a href="../../../">DS·Visual 算法地图</a><h1>' + title + '</h1><p>' + summary +
    '</p><p>时间复杂度 ' + escape(a.complexity.time) + ' · 空间复杂度 ' + escape(a.complexity.space) +
    '</p>' + sections + '</main></div>';
  const html = template.replaceAll('"./assets/', '"../../../assets/')
    .replace(/<title>.*?<\/title>/, () => '<title>' + title + '动画演示与代码 | DS·Visual</title>')
    .replace(/<meta name="description"[^>]*>/, () => '<meta name="description" content="' + title + '可视化。' + summary + '" />')
    .replace('</head>', canonical(url) + '</head>')
    .replace('<div id="root"></div>', () => content);
  if (!html.includes('data-algorithm=')) throw new Error('Missing page root');
  await mkdir(dir, { recursive: true });
  await writeFile(dir + 'index.html', html);
}
const entries = urls.map(url => '  <url><loc>' + escape(url) + '</loc></url>');
await writeFile('dist/sitemap.xml', [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...entries, '</urlset>',
].join('\n'));
console.log('Generated ' + urls.length + ' sitemap URLs for ' + site.href);

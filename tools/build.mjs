// Bundle everything into one self-contained HTML file: dist/gloamtide.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2022', logLevel: 'warning' })).outputFiles[0].text;
const css = readFileSync('src/ui/style.css', 'utf8');
const html = readFileSync('index.html', 'utf8')
  .replace('<link rel="stylesheet" href="src/ui/style.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="src/main.js"></script>', () => `<script>${js.replace(/<\/script/g, '<\\/script')}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/gloamtide.html', html);
writeFileSync('dist/index.html', html);
console.log('dist/gloamtide.html', (html.length / 1024).toFixed(0) + ' kB');

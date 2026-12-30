import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';

const out = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', write: false, minify: false, loader: { '.bin': 'binary', '.webp': 'dataurl', '.mp3': 'binary' } });
const js = out.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const html = readFileSync('src/index.html', 'utf8').replace('/*BUNDLE*/', () => js);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
copyFileSync('src/menu.mp3', 'dist/menu.mp3'); // streamed, not packed into the page
console.log('dist/index.html', (html.length / 1024).toFixed(0), 'KB');

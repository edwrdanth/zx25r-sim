// Builds two versions of the simulator:
//   dist/zx25r-sim.html  one file, just double-click it
//   dist/site/           a folder for web hosting
// The 3D model, textures and sound are not in this repository. Put them in ./assets,
// or point ZX25R_ASSETS at the folder that holds them. See docs/ASSETS.md.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const invokedFrom = process.cwd();
process.chdir(path.dirname(fileURLToPath(import.meta.url)));

const ASSETS = process.env.ZX25R_ASSETS ? path.resolve(invokedFrom, process.env.ZX25R_ASSETS) : path.resolve('assets');
const CORE = ['model.bin', 'model.json', 'engine.flac', 'engine.json', 'pops.bin', 'skid.flac', 'aero.bin', 'aero.json'];
const asset = f => path.join(ASSETS, f);

const missing = CORE.filter(f => !fs.existsSync(asset(f)));
const textures = fs.existsSync(asset('tex')) ? fs.readdirSync(asset('tex')).filter(f => f.endsWith('.webp')) : [];
if (!textures.length) missing.push('tex/*.webp');
if (missing.length) {
  console.error(`Cannot build: the private asset folder is missing or incomplete.\n\n  Folder:  ${ASSETS}\n  Missing: ${missing.join(', ')}\n\nThe assets are not part of this repository. Set ZX25R_ASSETS to the folder that\nholds them, or read docs/ASSETS.md for the list of files.`);
  process.exit(1);
}
const files = [...CORE, ...textures.map(f => 'tex/' + f)];

// ---------- JavaScript
// The engine sound runs inside an audio worklet, so its source is also bundled as text.
const engineCore = fs.readFileSync('src/enginecore.js', 'utf8').replace(/export class/, 'class');
const engineCoreAsText = {
  name: 'core',
  setup(b) {
    b.onResolve({ filter: /^enginecore-src$/ }, () => ({ path: 'core', namespace: 'core' }));
    b.onLoad({ filter: /.*/, namespace: 'core' }, async () => ({
      contents: 'export default ' + JSON.stringify((await esbuild.transform(engineCore, { minify: true, target: 'es2021', keepNames: false })).code),
      loader: 'js',
    }));
  },
};
const bundle = await esbuild.build({
  entryPoints: ['src/main.js'], bundle: true, minify: !process.argv.includes('--dev'), format: 'iife', target: 'es2021',
  write: false, legalComments: 'none', plugins: [engineCoreAsText],
  define: { __TEX__: JSON.stringify(textures.map(f => f.replace('.webp', ''))) },
});
const js = bundle.outputFiles[0].text;

// ---------- CSS and fonts
const FONTS = [
  ['Barlow Condensed', 500, 'normal', 'barlow-condensed'],
  ['Barlow Condensed', 600, 'normal', 'barlow-condensed'],
  ['Barlow Condensed', 600, 'italic', 'barlow-condensed'],
  ['Barlow', 400, 'normal', 'barlow'],
  ['Barlow', 500, 'normal', 'barlow'],
];
async function css(inline) {
  let out = '';
  for (const [name, weight, style, dir] of FONTS) {
    const file = `${dir}-latin-${weight}-${style}.woff2`, from = `node_modules/@fontsource/${dir}/files/${file}`;
    if (!inline) fs.copyFileSync(from, 'dist/site/' + file);
    const url = inline ? 'data:font/woff2;base64,' + fs.readFileSync(from).toString('base64') : file;
    out += `@font-face{font-family:"${name}";font-weight:${weight};font-style:${style};font-display:block;src:url(${url}) format("woff2")}`;
  }
  return out + (await esbuild.transform(fs.readFileSync('src/style.css', 'utf8'), { loader: 'css', minify: true })).code;
}

// ---------- HTML
const html = fs.readFileSync('src/index.html', 'utf8');
const fill = (h, pairs) => { for (const [k, v] of pairs) h = h.split(k).join(v); return h; };
const mime = f => f.endsWith('.webp') ? 'image/webp' : f.endsWith('.json') ? 'application/json' : f.endsWith('.flac') ? 'audio/flac' : 'application/octet-stream';

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist/site/tex', { recursive: true });

const data = files.map(f => `<script type="text/plain" data-f="${f}" data-m="${mime(f)}">${fs.readFileSync(asset(f)).toString('base64')}</script>`).join('\n');
fs.writeFileSync('dist/zx25r-sim.html', fill(html, [['/*CSS*/', await css(true)], ['<!--DATA-->', data], ['/*JS*/', js.replace(/<\/script/g, '<\\/script')]]));

for (const f of files) fs.copyFileSync(asset(f), 'dist/site/' + f);
fs.writeFileSync('dist/site/app.js', js);
fs.writeFileSync('dist/site/index.html', fill(html, [['/*CSS*/', await css(false)], ['<!--DATA-->', ''], ['<script>/*JS*/</script>', '<script src="app.js"></script>']]));

console.log(`dist/zx25r-sim.html  ${(fs.statSync('dist/zx25r-sim.html').size / 1048576).toFixed(2)} MB\ndist/site/           ${files.length + 2 + FONTS.length} files, JS ${(js.length / 1024).toFixed(0)} KB`);

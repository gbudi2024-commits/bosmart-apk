import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist-arb');
const assetsDir = path.join(distDir, 'assets');
const publicBackupPath = path.join(rootDir, 'public', 'arb-backup.html');
const distBackupPath = path.join(distDir, 'arb-backup.html');

const entryHtmlPath = fs.existsSync(path.join(distDir, 'arb.html'))
  ? path.join(distDir, 'arb.html')
  : path.join(distDir, 'index.html');

if (!fs.existsSync(entryHtmlPath) || !fs.existsSync(assetsDir)) {
  console.error('Folder dist-arb/ belum tersedia. Jalankan "vite build --config vite.config.arb.ts" terlebih dahulu.');
  process.exit(1);
}

let html = fs.readFileSync(entryHtmlPath, 'utf8');
const files = fs.readdirSync(assetsDir);

const cssFiles = files.filter((f) => f.endsWith('.css'));
const jsFiles = files.filter((f) => f.endsWith('.js'));
const imageFiles = files.filter((f) => /\.(png|jpe?g|webp|svg|gif)$/i.test(f));

const combinedCss = cssFiles
  .map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8'))
  .join('\n');

let combinedJs = jsFiles
  .map((f) =>
    fs
      .readFileSync(path.join(assetsDir, f), 'utf8')
      .replace(/<\/script/gi, '<\\/script')
      .replace(/<!--/g, '\\x3C!--')
  )
  .join('\n');

for (const imgFile of imageFiles) {
  const ext = path.extname(imgFile).toLowerCase().replace('.', '');
  const mime =
    ext === 'svg'
      ? 'image/svg+xml'
      : ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : `image/${ext}`;
  const b64 = fs.readFileSync(path.join(assetsDir, imgFile)).toString('base64');
  const dataUri = `data:${mime};base64,${b64}`;
  combinedJs = combinedJs.split(`/assets/${imgFile}`).join(dataUri);
  html = html.split(`/assets/${imgFile}`).join(dataUri);
}

html = html.replace(/<script[^>]*src=["']\/_aistudio-iframe\.js[^"']*["'][^>]*><\/script>\s*/gi, '');
html = html.replace(/<script[^>]*src=["']\/assets\/[^"']+["'][^>]*><\/script>\s*/gi, '');
html = html.replace(/<link[^>]*href=["']\/assets\/[^"']+["'][^>]*>\s*/gi, '');

const publicLogoPath = path.join(rootDir, 'public', 'cendekia-logo.png');
if (fs.existsSync(publicLogoPath)) {
  const logoB64 = fs.readFileSync(publicLogoPath).toString('base64');
  const logoDataUri = `data:image/png;base64,${logoB64}`;
  html = html.split('/cendekia-logo.png').join(logoDataUri);
}

const iconSvgPath = path.join(rootDir, 'public', 'icon.svg');
if (fs.existsSync(iconSvgPath)) {
  const svgUri = `data:image/svg+xml;base64,${fs.readFileSync(iconSvgPath).toString('base64')}`;
  html = html.replace(/href=["']\/icon\.svg["']/gi, `href="${svgUri}"`);
} else {
  html = html.replace(/<link[^>]*href=["']\/icon\.svg["'][^>]*>\s*/gi, '');
}

const appleIconPath = path.join(rootDir, 'public', 'apple-touch-icon.png');
if (fs.existsSync(appleIconPath)) {
  const pngUri = `data:image/png;base64,${fs.readFileSync(appleIconPath).toString('base64')}`;
  html = html.replace(/href=["']\/apple-touch-icon\.png["']/gi, `href="${pngUri}"`);
} else {
  html = html.replace(/<link[^>]*href=["']\/apple-touch-icon\.png["'][^>]*>\s*/gi, '');
}

if (combinedCss) {
  html = html.replace('</head>', () => `  <style>\n${combinedCss}\n    </style>\n  </head>`);
}

if (combinedJs) {
  html = html.replace(
    '</body>',
    () => `    <script>\n${combinedJs}\n    </script>\n  </body>`
  );
}

fs.mkdirSync(path.dirname(publicBackupPath), { recursive: true });
fs.writeFileSync(publicBackupPath, html, 'utf8');
fs.writeFileSync(distBackupPath, html, 'utf8');

const sizeMb = (Buffer.byteLength(html, 'utf8') / (1024 * 1024)).toFixed(2);
console.log(`ARB HTML tunggal berhasil dibuat (${sizeMb} MB):`);
console.log(`- ${publicBackupPath}`);
console.log(`- ${distBackupPath}`);

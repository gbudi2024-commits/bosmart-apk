import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist-library');
const assetsDir = path.join(distDir, 'assets');
const publicBackupPath = path.join(rootDir, 'public', 'library-backup.html');
const distBackupPath = path.join(distDir, 'library-backup.html');

const entryHtmlPath = fs.existsSync(path.join(distDir, 'library.html'))
  ? path.join(distDir, 'library.html')
  : path.join(distDir, 'index.html');

if (!fs.existsSync(entryHtmlPath) || !fs.existsSync(assetsDir)) {
  console.error(
    'Folder dist-library/ belum tersedia. Jalankan "vite build --config vite.config.library.ts" terlebih dahulu.'
  );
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

const publicLogoPath = path.join(rootDir, 'public', 'cendekia-logo.png');
if (fs.existsSync(publicLogoPath)) {
  const logoB64 = fs.readFileSync(publicLogoPath).toString('base64');
  const logoDataUri = `data:image/png;base64,${logoB64}`;
  html = html.split('/cendekia-logo.png').join(logoDataUri);
}

html = html.replace(/<script[^>]*src=["']\/assets\/[^"']+["'][^>]*><\/script>\s*/gi, '');
html = html.replace(/<link[^>]*href=["']\/assets\/[^"']+["'][^>]*>\s*/gi, '');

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
console.log(`Cendekia Library HTML tunggal berhasil dibuat (${sizeMb} MB):`);
console.log(`- ${publicBackupPath}`);
console.log(`- ${distBackupPath}`);

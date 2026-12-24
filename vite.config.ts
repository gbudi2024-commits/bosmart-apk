import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({mode}) => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'cendekia-logo.png',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Give Me Five - Portal Sekolah Offline',
          short_name: 'GMF Sekolah',
          description:
            'Aplikasi Desktop & Offline BOSMART, ARB & RKAS 2027, dan Cendekia Library untuk manajemen sekolah.',
          theme_color: '#4f46e5',
          background_color: '#f8fafc',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/\.netlify\/functions\//,
            /^\/assets\//,
          ],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: [
            'assets/aistudio/**',
            '*-backup.html',
            'gmf-desktop-offline.html',
            'gmf-desktop-electron.zip',
            'bosmart-full-backup.zip',
            '*.zip',
            '*.gs',
            '*.pdf',
          ],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'serve-backup-html-download',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (!req.url) {
              next();
              return;
            }
            if (req.url.startsWith('/gmf-desktop-electron.zip')) {
              const zipPath = path.resolve(__dirname, 'public/gmf-desktop-electron.zip');
              if (fs.existsSync(zipPath)) {
                res.setHeader('Content-Type', 'application/zip');
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
                res.setHeader(
                  'Content-Disposition',
                  'attachment; filename="GiveMeFive-Desktop-Electron.zip"'
                );
                fs.createReadStream(zipPath).pipe(res);
                return;
              }
            }
            if (req.url.startsWith('/bosmart-full-backup.zip')) {
              const zipPath = path.resolve(__dirname, 'public/bosmart-full-backup.zip');
              if (fs.existsSync(zipPath)) {
                res.setHeader('Content-Type', 'application/zip');
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
                res.setHeader(
                  'Content-Disposition',
                  'attachment; filename="BOSMART-Full-Backup.zip"'
                );
                fs.createReadStream(zipPath).pipe(res);
                return;
              }
            }
            if (
              req.url.startsWith('/bosmart-backup.html') ||
              req.url.startsWith('/arb-backup.html') ||
              req.url.startsWith('/library-backup.html') ||
              req.url.startsWith('/gmf-desktop-offline.html')
            ) {
              const targetName = req.url.startsWith('/gmf-desktop-offline.html')
                ? 'public/gmf-desktop-offline.html'
                : req.url.startsWith('/library-backup.html')
                ? 'public/library-backup.html'
                : req.url.startsWith('/arb-backup.html')
                ? 'public/arb-backup.html'
                : 'public/bosmart-backup.html';
              const downloadFilename = req.url.startsWith('/gmf-desktop-offline.html')
                ? 'GiveMeFive-Suite-Offline.html'
                : 'index.html';
              const filePath = path.resolve(__dirname, targetName);
              if (fs.existsSync(filePath)) {
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
                if (req.url.includes('download=1')) {
                  res.setHeader(
                    'Content-Disposition',
                    `attachment; filename="${downloadFilename}"`
                  );
                }
                fs.createReadStream(filePath).pipe(res);
                return;
              }
            }
            const gsMap: Record<string, { file: string; downloadName: string }> = {
              '/Code-Sekolah.gs': {
                file: 'public/Code-Sekolah.gs',
                downloadName: 'Code.gs',
              },
              '/Code-Cendekia.gs': {
                file: 'public/Code-Cendekia.gs',
                downloadName: 'Code-Cendekia.gs',
              },
              '/Code-BOSMART-Sekolah.gs': {
                file: 'public/Code-BOSMART-Sekolah.gs',
                downloadName: 'Code-BOSMART-Sekolah.gs',
              },
              '/Code-BOSMART-Sekolah-Lengkap.gs': {
                file: 'public/Code-BOSMART-Sekolah-Lengkap.gs',
                downloadName: 'Code-BOSMART-Lengkap.gs',
              },
              '/Code-BOSMART-Master.gs': {
                file: 'public/Code-BOSMART-Master.gs',
                downloadName: 'Code-BOSMART-Master.gs',
              },
            };
            const reqPath = req.url.split('?')[0];
            const gsEntry = gsMap[reqPath];
            if (gsEntry) {
              const gsPath = path.resolve(__dirname, gsEntry.file);
              if (fs.existsSync(gsPath)) {
                res.setHeader('Content-Type', 'text/plain; charset=utf-8');
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
                if (req.url.includes('download=1')) {
                  res.setHeader(
                    'Content-Disposition',
                    `attachment; filename="${gsEntry.downloadName}"`
                  );
                }
                fs.createReadStream(gsPath).pipe(res);
                return;
              }
            }
            next();
          });
        },
      },
    ],
    build: {
      sourcemap: false,
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          arb: path.resolve(__dirname, 'arb.html'),
          library: path.resolve(__dirname, 'library.html'),
          suite: path.resolve(__dirname, 'suite.html'),
        },
      },
    },
    esbuild:
      mode === 'production'
        ? {
            drop: ['console', 'debugger'],
            legalComments: 'none',
          }
        : undefined,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

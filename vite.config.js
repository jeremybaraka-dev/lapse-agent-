import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';

// The same rules as the hosting headers (public/_headers, vercel.json), also written into every page at build
// time, so they hold even on a host that ignores header files. (frame-ancestors only works as a header.)
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self'",
  "connect-src 'self' https://*.supabase.co",
  'frame-src https://challenges.cloudflare.com',
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  'upgrade-insecure-requests',
].join('; ');

const FIRST_FONTS = /(archivo-latin-wdth|manrope-latin-wght)-normal-[^/]+\.woff2$/;
const PAGES = ['/', '/privacy.html', '/terms.html'];
const escHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// The site's own address and a contact email come from the host's settings (see LAUNCH.md):
//   SITE_URL       e.g. https://lapse.co.ke  (canonical links, the share image, the sitemap)
//   CONTACT_EMAIL  e.g. hello@lapse.co.ke    (the privacy and terms pages)
function site(mode) {
  const env = loadEnv(mode, process.cwd(), '');
  const url = (env.SITE_URL || env.VITE_SITE_URL || '').trim().replace(/\/$/, '');
  const contact = (env.CONTACT_EMAIL || env.VITE_CONTACT_EMAIL || '').trim();
  let warned = false;
  return {
    name: 'lapse-site',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const build = !ctx.server;
        if (build && !warned && (!url || !contact)) {
          warned = true;
          console.warn(`\n  Lapse: set ${[!url && 'SITE_URL', !contact && 'CONTACT_EMAIL'].filter(Boolean).join(' and ')} in the host's environment before publishing (see LAUNCH.md).\n`);
        }
        let out = html
          .replaceAll('__SITE_URL__', escHtml(url))
          .replaceAll('__CONTACT__', contact ? `<a href="mailto:${escHtml(contact)}">${escHtml(contact)}</a>` : 'the form on <a href="/#demo">our home page</a>');
        // without the address, links that must be absolute are left out rather than left wrong
        if (!url) out = out.replace(/\n\s*<!-- what the page is about[^>]*-->\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '');
        if (!url) out = out.replace(/\n\s*<link rel="canonical"[^>]*>/g, '').replace(/\n\s*<meta property="og:url"[^>]*>/g, '');
        // the two fonts the first screen is set in start downloading at once, instead of after the stylesheet
        const fonts = Object.keys(ctx.bundle || {}).filter((f) => FIRST_FONTS.test(f));
        if (build && /<body class="site/.test(out)) out = out.replace('</title>', `</title>${fonts.map((f) => `\n    <link rel="preload" href="/${f}" as="font" type="font/woff2" crossorigin />`).join('')}`);
        if (build) out = out.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
        return out;
      },
    },
    generateBundle() {
      // dashboard.html carries its own noindex; it isn't blocked here, or search engines could never read that
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n${url ? `\nSitemap: ${url}/sitemap.xml\n` : ''}`,
      });
      if (url)
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.map((p) => `  <url><loc>${url}${p}</loc></url>`).join('\n')}\n</urlset>\n`,
        });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [site(mode)],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        dashboard: resolve(import.meta.dirname, 'dashboard.html'),
        privacy: resolve(import.meta.dirname, 'privacy.html'),
        terms: resolve(import.meta.dirname, 'terms.html'),
        notFound: resolve(import.meta.dirname, '404.html'),
      },
    },
  },
}));

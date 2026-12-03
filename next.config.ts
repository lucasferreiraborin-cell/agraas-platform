import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host
  : "*.supabase.co";

// P1.3 pentest note — CSP unsafe-inline (accepted risk, documented below)
// ---------------------------------------------------------------------
// `script-src 'unsafe-inline'` is required by Next.js App Router because it
// inlines a small bootstrap/hydration JSON blob in a <script> tag on every
// page. Removing it without a nonce infrastructure causes hydration failures.
//
// Nonce-based CSP would fix this but requires:
//   1. Middleware that generates a per-request nonce + sets res header
//   2. `next.config.ts` cspHeader moved to middleware (dynamic, not static)
//   3. All <script> + <style> tags in layout.tsx receiving the nonce prop
// TODO: Implement nonce-based CSP in a dedicated sprint.
//       Reference: https://nextjs.org/docs/app/building-your-application/configuring/content-security-policy
//
// `style-src 'unsafe-inline'` is needed for Tailwind's runtime class injection
// and Next.js critical CSS inlining. This is a known acceptable risk.

const cspHeader = [
  "default-src 'self'",
  // Scripts: self + Sentry CDN. 'unsafe-inline' required by Next.js — see note above.
  // 'unsafe-eval' SÓ em `next dev`: o webpack do modo dev avalia código com eval; sem
  // isto nenhum JS roda localmente (animações, formulários) e nada visual pode ser
  // testado antes do deploy (achado 03/12/2026). Produção não muda.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""} https://browser.sentry-cdn.com`,
  // Styles: self + inline (Next.js injects critical CSS)
  "style-src 'self' 'unsafe-inline'",
  // Images: self + data URIs + Supabase storage + Leaflet/OpenStreetMap + Carto tiles + Unsplash (fotos LP/sobre)
  `img-src 'self' data: blob: https://${supabaseHost} https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://images.unsplash.com`,
  // Fonts: self
  "font-src 'self'",
  // API connections: self + Supabase + Sentry + OpenStreetMap + Carto (Leaflet tile attribution)
  `connect-src 'self' https://${supabaseHost} https://*.ingest.sentry.io https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com`,
  // Frames: none
  "frame-src 'none'",
  // Objects: none
  "object-src 'none'",
  // Base URI: self only
  "base-uri 'self'",
  // Form action: self only
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      ...(process.env.NEXT_PUBLIC_SUPABASE_URL
        ? [
            {
              protocol: "https" as const,
              hostname: supabaseHost,
              pathname: "/storage/v1/object/public/**",
            },
          ]
        : []),
    ],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
  },
  compress: true,
  poweredByHeader: false,
  async redirects() {
    return [
      // Planos ocultado enquanto pricing não está definido (foco 100% bovino,
      // decisão Lucas 06/07/2026). Página e código mantidos — só a rota redireciona.
      { source: "/planos", destination: "/em-breve", permanent: false },
      // 26/11/2026: a tela antiga de importação duplicava animais (D-11). O
      // importador novo (prévia, conferência, desfazer) fica no portal Gestão.
      { source: "/migrar-dados", destination: "/gestao/importar", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: cspHeader },
          // HSTS: includeSubDomains + preload required for submission to https://hstspreload.org
          // Once submitted, www.agraas.com.br and all subdomains are hardcoded HTTPS in browsers.
          // WARNING: preload is irreversible short-term — only add if all subdomains serve HTTPS.
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        source: "/_next/static/(.*)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/globe/(.*)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=2592000, immutable" },
        ],
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  // Suppress the Sentry CLI output during builds
  silent: true,
  // Automatically tree-shake Sentry logger statements
  disableLogger: true,
  // Upload source maps only in CI/production
  widenClientFileUpload: true,
  // P1.2 pentest fix — strip source maps from the client bundle after uploading
  // to Sentry so they are not publicly accessible via the Vercel CDN.
  // @sentry/nextjs v8+ uses `sourcemaps.deleteSourcemapsAfterUpload` instead of `hideSourceMaps`.
  sourcemaps: {
    deleteSourcemapsAfterUpload: true,
  },
});

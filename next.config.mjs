// De onde o navegador pode carregar cada coisa. Fora desta lista, nada carrega (scripts de outro site, por exemplo).
// Supabase: dados, arquivos e tempo real. Cloudflare: o anti-robô (Turnstile) do cadastro e do login.
// 'unsafe-inline' nos scripts é preciso para o Next.js; 'unsafe-eval' só no modo de desenvolvimento.
const SUPABASE = 'https://*.supabase.co';
const CLOUDFLARE = 'https://challenges.cloudflare.com';
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''} ${CLOUDFLARE}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${SUPABASE}`,
  "font-src 'self' data:",
  `connect-src 'self' ${SUPABASE} wss://*.supabase.co ${CLOUDFLARE}`,
  `media-src 'self' data: blob: ${SUPABASE}`,
  `frame-src ${CLOUDFLARE}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  ...(process.env.NODE_ENV === 'development' ? [] : ['upgrade-insecure-requests'])
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // as wikis do repositório são lidas em tempo de execução
  outputFileTracingIncludes: { '/*': ['./content/**/*'], '/**/*': ['./content/**/*'] },
  poweredByHeader: false,
  // Proteções do navegador: o site não abre escondido dentro de outro site, não aceita formulários
  // enviados para fora e não deixa outro site usar câmera/microfone/localização em nome dele.
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: CSP },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }
      ]
    }];
  }
};
export default nextConfig;

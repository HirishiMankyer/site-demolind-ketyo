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
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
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

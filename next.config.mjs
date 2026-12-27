/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // as wikis do repositório são lidas em tempo de execução
  outputFileTracingIncludes: { '/*': ['./content/**/*'], '/**/*': ['./content/**/*'] }
};
export default nextConfig;

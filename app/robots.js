// O site é fechado para membros: buscadores não precisam indexar nada.
export default function robots() {
  return { rules: [{ userAgent: '*', disallow: '/' }] };
}

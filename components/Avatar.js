export default function Avatar({ perfil, grande }) {
  const cls = grande ? 'avatar g' : 'avatar';
  if (perfil?.foto_url) return <img className={cls} src={perfil.foto_url} alt="" />;
  return <span className={cls} aria-hidden="true">{(perfil?.nome || '?').trim().charAt(0).toUpperCase()}</span>;
}

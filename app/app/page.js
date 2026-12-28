import PaginaInstalar from '../../components/InstalarApp';

export const metadata = { title: 'App para celular' };

export default function App() {
  return (
    <div className="wrap" style={{ maxWidth: 720, display: 'grid', gap: 14 }}>
      <div className="row" style={{ gap: 14, flexWrap: 'nowrap' }}>
        <img src="/icone-192.png" alt="" width={64} height={64} style={{ borderRadius: 14 }} />
        <div>
          <h1 style={{ fontSize: 26, margin: 0 }}>App Demolind Ketyo</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>Wiki, sessões ao vivo, Biblioteca e avisos no celular.</p>
        </div>
      </div>
      <PaginaInstalar />
    </div>
  );
}

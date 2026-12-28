import Link from 'next/link';
import { clienteServidor } from '../../../lib/supabase/server';
import { configDrive } from '../../../lib/drive';
import SincronizarDrive from '../../../components/SincronizarDrive';

export const metadata = { title: 'Google Drive · Equipe' };
export const maxDuration = 60;
const quando = (d) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '—');
const SIT = { ok: ['igual ao site', ''], importado: ['atualizou a wiki', 'cargo'], novo: ['criada como rascunho', 'rascunho'], erro: ['erro', 'oculta'] };

export default async function Drive() {
  const { chave, pasta, email } = configDrive();
  const sb = await clienteServidor();
  const { data: lista, error } = await sb.from('drive_arquivos').select('*').order('sincronizado_em', { ascending: false, nullsFirst: false }).limit(200);
  const pronto = chave && chave !== 'invalida' && pasta;
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="card" style={{ display: 'grid', gap: 10 }}>
        <h2 style={{ fontSize: 16, margin: 0 }}>Sincronização com o Google Drive</h2>
        {pronto ? (
          <>
            <p className="small" style={{ margin: 0 }}>A pasta é conferida a cada 10 minutos. Um .docx alterado vira a versão atual da wiki com o mesmo nome; um .docx novo vira uma wiki em rascunho.</p>
            <p className="small muted" style={{ margin: 0 }}>Conta do site: <code>{email}</code> · <a className="wl" href={`https://drive.google.com/drive/folders/${pasta}`} target="_blank" rel="noopener">abrir a pasta</a></p>
            <SincronizarDrive />
          </>
        ) : <p className="msg erro" style={{ margin: 0 }}>{chave === 'invalida' ? 'A variável GOOGLE_DRIVE_KEY não é um JSON válido.' : 'Ainda não configurado: faltam as variáveis GOOGLE_DRIVE_KEY e DRIVE_PASTA no Vercel.'}</p>}
      </section>
      {error && <div className="msg erro">{/drive_arquivos/.test(error.message) ? 'Falta rodar o drive.sql no Supabase.' : error.message}</div>}
      {lista?.length > 0 && (
        <section className="card">
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Arquivos da pasta</h2>
          <table className="tabela"><thead><tr><th>Arquivo</th><th>Situação</th><th>Alterado no Drive</th><th>Conferido</th></tr></thead>
            <tbody>{lista.map((a) => (
              <tr key={a.arquivo_id}>
                <td>{a.slug ? <Link className="wl" href={`/wiki/${a.slug}`}>{a.nome}</Link> : a.nome}</td>
                <td><span className={`tag ${SIT[a.situacao]?.[1] || ''}`} style={{ marginLeft: 0 }}>{SIT[a.situacao]?.[0] || a.situacao}</span>{a.versao ? <span className="small muted"> · v{a.versao}</span> : null}{a.erro && <div className="small" style={{ color: '#b91c1c' }}>{a.erro}</div>}</td>
                <td className="small">{quando(a.modificado_em)}</td><td className="small">{quando(a.sincronizado_em)}</td>
              </tr>
            ))}</tbody></table>
        </section>
      )}
    </div>
  );
}

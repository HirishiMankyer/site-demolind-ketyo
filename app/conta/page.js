import Link from 'next/link';
import { rotuloCargo } from '../../lib/cargos';
import { redirect } from 'next/navigation';
import { sairDeTodos } from '../acoes/seguranca';
import ApagarConta from '../../components/ApagarConta';
import FormAcao from '../../components/FormAcao';
import FotoPerfil from '../../components/FotoPerfil';
import AvisoNome from '../../components/AvisoNome';
import { salvarPerfil, salvarPrivacidade } from '../acoes/conta';
import { redefinirSenha } from '../acoes/auth';
import { getViewer, CARGOS } from '../../lib/viewer';
import { clienteServidor } from '../../lib/supabase/server';

export const metadata = { title: 'Minha conta' };

export default async function Conta({ searchParams }) {
  const v = await getViewer();
  if (!v) redirect('/entrar?para=/conta');
  const sp = await searchParams;
  const sb = await clienteServidor();
  const [{ data: pres }, { data: avisos }] = await Promise.all([
    sb.from('presenca').select('*').eq('id', v.id).single(),
    sb.from('nomes_alterados').select('nome_anterior, nome_novo, em').eq('perfil', v.id).eq('visto', false).order('em', { ascending: false })
  ]);
  const p = v.perfil;
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <h1 style={{ fontSize: 26, margin: '0 0 4px' }}>Minha conta</h1>
      <p className="small muted" style={{ marginTop: 0 }}>{v.email} · <span className="tag cargo">{rotuloCargo(p)}</span> · <Link className="wl" href={`/membros/${v.id}`}>ver meu perfil</Link></p>
      {sp?.novo && <div className="msg ok" style={{ marginBottom: 14 }}>Conta criada! Complete seu perfil quando quiser.</div>}
      <AvisoNome avisos={avisos || []} />

      <section className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Perfil</h2>
        <div style={{ marginBottom: 16 }}><FotoPerfil perfil={p} /></div>
        <FormAcao acao={salvarPerfil} botao="Salvar perfil">
          <label>Nome{p.nome_travado && <span className="small muted"> — travado pela equipe</span>}
            <input className="input" name="nome" defaultValue={p.nome} disabled={p.nome_travado} minLength={2} maxLength={40} />
          </label>
          <label>Apelidos (separados por vírgula)<input className="input" name="apelidos" defaultValue={(p.apelidos || []).join(', ')} /></label>
          <label>Idade<input className="input" name="idade" type="number" min={1} max={120} defaultValue={p.idade || ''} style={{ width: 120 }} /></label>
          <label className="check"><input type="checkbox" name="mostrar_idade" defaultChecked={!!p.mostrar_idade} /> Mostrar minha idade no perfil para os outros membros <span className="small muted">(desligado, só você e a equipe veem)</span></label>
          <label>Descrição<textarea name="descricao" defaultValue={p.descricao} maxLength={2000} /></label>
        </FormAcao>
      </section>

      <section className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Lista de on-line</h2>
        <FormAcao acao={salvarPrivacidade} botao="Salvar">
          <label className="check"><input type="checkbox" name="invisivel" defaultChecked={pres?.invisivel} /> Aparecer como invisível</label>
          <label className="check"><input type="checkbox" name="ocultar_local" defaultChecked={pres?.ocultar_local} /> Ocultar onde estou no site</label>
          <label className="check"><input type="checkbox" name="ocultar_visto" defaultChecked={pres?.ocultar_visto} /> Ocultar quando saí do site</label>
          <label className="check"><input type="checkbox" name="ocultar_lidas" defaultChecked={pres?.ocultar_lidas} /> Ocultar quando visualizei as mensagens ("Visto por")</label>
          <p className="small muted" style={{ margin: 0 }}>O Narrador e os editores continuam vendo quem está invisível, onde cada um está, quando saiu e quando visualizou as mensagens.</p>
        </FormAcao>
      </section>

      <section className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Leitura e avisos</h2>
        <p className="small" style={{ margin: 0, lineHeight: 1.6 }}>O site registra até onde você leu cada wiki, para mostrar seu progresso e o "continuar de onde parei". O Narrador e os editores também veem esse progresso. Escolha quais avisos receber em <Link className="wl" href="/notificacoes">Notificações</Link>.</p>
      </section>

      <section className="card">
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Trocar senha</h2>
        <FormAcao acao={redefinirSenha} botao="Salvar senha">
          <label>Senha nova<input className="input" name="senha" type="password" required minLength={8} autoComplete="new-password" /></label>
          <label>Repita a senha<input className="input" name="senha2" type="password" required minLength={8} autoComplete="new-password" /></label>
        </FormAcao>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Segurança da conta</h2>
        <p className="small" style={{ marginTop: 0 }}>Achou que alguém entrou na sua conta, ou esqueceu ela aberta num aparelho que não é seu? Saia de todos os aparelhos e depois troque a senha.</p>
        <form action={sairDeTodos}><button className="btn danger">Sair de todos os aparelhos</button></form>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Meus dados</h2>
        <p className="small" style={{ marginTop: 0 }}>Veja o que o site guarda sobre você na <Link className="wl" href="/privacidade">Política de privacidade</Link>.</p>
        <div className="row" style={{ gap: 8 }}>
          <a className="btn" href="/api/meus-dados" download>⬇ Baixar meus dados</a>
        </div>
        {p.cargo !== 'narrador' && <ApagarConta nome={p.nome} />}
      </section>
    </div>
  );
}

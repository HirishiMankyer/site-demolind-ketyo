import Link from 'next/link';
import { rotuloCargo } from '../../lib/cargos';
import { redirect } from 'next/navigation';
import { sairDeTodos, gerarMeusCodigos, tirarMeuEmail, adicionarEmail } from '../acoes/seguranca';
import { semEmail } from '../../lib/guard';
import ApagarConta from '../../components/ApagarConta';
import { DoisFatoresConta } from '../../components/DoisFatores';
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
  const [{ data: pres }, { data: avisos }, { data: nCodigos }, { data: meusAvisos }] = await Promise.all([
    sb.from('presenca').select('*').eq('id', v.id).single(),
    sb.from('nomes_alterados').select('nome_anterior, nome_novo, em').eq('perfil', v.id).eq('visto', false).order('em', { ascending: false }),
    sb.rpc('meus_codigos_guard'),
    sb.from('avisos_membro').select('id, quantidade, motivo, estado, analisado_em, valido_ate').eq('perfil', v.id).order('analisado_em', { ascending: false }).limit(30)
  ]);
  const quandoAviso = (d) => (d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');
  const avisosAtivos = (meusAvisos || []).filter((a) => a.estado === 'valido' && new Date(a.valido_ate) > new Date());
  const nAtivos = avisosAtivos.reduce((s, a) => s + a.quantidade, 0);
  const temEmail = !semEmail(v.email);
  const p = v.perfil;
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <h1 style={{ fontSize: 26, margin: '0 0 4px' }}>Minha conta</h1>
      <p className="small muted" style={{ marginTop: 0 }}>{temEmail ? v.email : 'Sem e-mail (entra com o nome)'} · <span className="tag cargo">{rotuloCargo(p)}</span> · <Link className="wl" href={`/membros/${v.id}`}>ver meu perfil</Link></p>
      {sp?.novo && <div className="msg ok" style={{ marginBottom: 14 }}>Conta criada! Complete seu perfil quando quiser.</div>}
      {sp?.aviso === 'senha-nova' && <div className="msg ok" style={{ marginBottom: 14 }}>Senha nova criada. Você já está dentro da conta.</div>}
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
        <h2 style={{ fontSize: 16, marginTop: 0 }}>E-mail e forma de entrar</h2>
        {temEmail ? (
          <>
            <p className="small" style={{ marginTop: 0 }}>Você entra com <b>{p.nome}</b> ou <b>{v.email}</b>, e recupera a senha pelo e-mail. Se preferir não deixar o e-mail guardado no site, tire-o: você passa a entrar só com o nome e a senha e recebe códigos D.K Guard para recuperar a senha.</p>
            {p.cargo !== 'narrador' ? (
              <details><summary className="small" style={{ cursor: 'pointer' }}>Tirar meu e-mail da conta…</summary>
                <FormAcao acao={tirarMeuEmail} botao="Tirar meu e-mail">
                  <label>Senha atual<input className="input" name="senha" type="password" required autoComplete="current-password" /></label>
                  <p className="small muted" style={{ margin: 0 }}>Depois disso, o "Esqueci a senha" por e-mail deixa de funcionar para você: guarde os códigos D.K Guard que vão aparecer.</p>
                </FormAcao>
              </details>
            ) : <p className="small muted" style={{ margin: 0 }}>A conta do Narrador fica com o e-mail, para você sempre conseguir recuperar o acesso.</p>}
          </>
        ) : (
          <>
            <p className="small" style={{ marginTop: 0 }}>Sua conta <b>não tem e-mail</b>: você entra com o nome <b>{p.nome}</b> e a senha. Se esquecer a senha, use um código D.K Guard. Se quiser, pode pôr um e-mail para recuperar por ele também.</p>
            <details><summary className="small" style={{ cursor: 'pointer' }}>Pôr um e-mail…</summary>
              <FormAcao acao={adicionarEmail} botao="Salvar e-mail">
                <label>E-mail<input className="input" name="email" type="email" required autoComplete="email" /></label>
                <label>Senha atual<input className="input" name="senha" type="password" required autoComplete="current-password" /></label>
              </FormAcao>
            </details>
          </>
        )}
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>🛡 Códigos D.K Guard</h2>
        <p className="small" style={{ marginTop: 0 }}>Cada código serve uma vez para criar uma senha nova em "Esqueci a senha", sem precisar de e-mail. {typeof nCodigos === 'number' ? <>Você tem <b>{nCodigos}</b> {nCodigos === 1 ? 'código' : 'códigos'} sem usar.</> : null} Se perder os códigos, peça ao Narrador: ele pode gerar um para você.</p>
        <FormAcao acao={gerarMeusCodigos} botao="🛡 Gerar meus códigos D.K Guard">
          <label>Confirme com a sua senha<input className="input" name="senha" type="password" required autoComplete="current-password" /></label>
          <p className="small muted" style={{ margin: 0 }}>Os códigos são criados pelo site, sorteados na hora: ninguém escolhe nem digita o código, nem você. {nCodigos > 0 ? 'Gerar de novo troca os códigos: os antigos que você não usou deixam de valer.' : ''}</p>
        </FormAcao>
      </section>

      <section id="avisos" className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>⚠ Avisos</h2>
        <p className="small" style={{ marginTop: 0 }}>{nAtivos ? <>Você tem <b>{nAtivos} de 3</b> Avisos ativos. Cada Aviso vale 30 dias; com 3 ativos, a conta é suspensa ou banida.</> : 'Você não tem nenhum Aviso ativo. 👍'} <Link className="wl" href="/regras">Ler as regras</Link></p>
        {(meusAvisos || []).length > 0 && (
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            {meusAvisos.map((a) => (
              <li key={a.id} style={{ opacity: a.estado === 'valido' && new Date(a.valido_ate) > new Date() ? 1 : 0.6 }}>
                {a.quantidade} {a.quantidade === 1 ? 'Aviso' : 'Avisos'} em {quandoAviso(a.analisado_em)}: {a.motivo || 'infração das regras'}
                {a.estado === 'anulado' ? ' · retirado pela moderação' : new Date(a.valido_ate) > new Date() ? ` · vale até ${quandoAviso(a.valido_ate)}` : ' · já expirou'}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="dois-fatores" className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>🔐 Verificação em duas etapas (2FA)</h2>
        <p className="small" style={{ marginTop: 0 }}>Além da senha, entrar pede um código de 6 números do app autenticador do seu celular. Assim, mesmo que alguém descubra a sua senha, não entra na sua conta. {['narrador', 'editor'].includes(p.cargo) ? 'Para a equipe, é obrigatória.' : 'É opcional, mas recomendada.'}</p>
        <DoisFatoresConta ativo={!!v.mfa?.ativo} equipe={['narrador', 'editor'].includes(p.cargo)} />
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

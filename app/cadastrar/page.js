import Link from 'next/link';
import { redirect } from 'next/navigation';
import FormAcao from '../../components/FormAcao';
import AntiRobo from '../../components/AntiRobo';
import { clienteServidor } from '../../lib/supabase/server';
import { cadastrar } from '../acoes/auth';
import { getViewer } from '../../lib/viewer';
import { supabaseLigado } from '../../lib/supabase/env';

export const metadata = { title: 'Cadastrar' };

export default async function Cadastrar({ searchParams }) {
  const sp = await searchParams;
  if (await getViewer()) redirect('/conta');
  const sb = await clienteServidor();
  const { data: cad } = sb ? await sb.rpc('situacao_cadastro') : { data: null };
  const aberto = cad?.aberto !== false, aprovacao = cad?.aprovacao !== false && !!cad;
  return (
    <div className="wrap"><div className="auth card">
      <h1>Criar conta</h1>
      <p className="small muted" style={{ marginTop: 0 }}>Já tem conta? <Link className="wl" href="/entrar">Entrar</Link></p>
      {!supabaseLigado ? <div className="msg erro">O cadastro ainda não foi configurado no site.</div> : (
        <FormAcao acao={cadastrar} botao="Criar conta">
          {!aberto && <div className="msg erro">Os cadastros estão fechados no momento. Só dá para criar conta com um código de convite da equipe.</div>}
          <label>Nome<input className="input" name="nome" required minLength={2} maxLength={40} autoComplete="nickname" /></label>
          <label>E-mail <span className="muted small">(opcional)</span><input className="input" name="email" type="email" autoComplete="email" placeholder="Deixe vazio para entrar só com o nome" /></label>
          <p className="small muted" style={{ margin: 0 }}>Sem e-mail, você entra com o <b>nome</b> e a senha, e ganha códigos <b>D.K Guard</b> para criar uma senha nova se esquecer. Com e-mail, dá para recuperar a senha por ele.</p>
          <label>Senha<input className="input" name="senha" type="password" required minLength={8} autoComplete="new-password" /></label>
          <label>Repita a senha<input className="input" name="senha2" type="password" required minLength={8} autoComplete="new-password" /></label>
          <label>Código de convite {aberto && <span className="muted small">(se tiver)</span>}<input className="input" name="convite" defaultValue={sp?.convite || ''} required={!aberto} maxLength={20} autoComplete="off" placeholder="DK-XXXXXX" style={{ textTransform: 'uppercase' }} /></label>
          <AntiRobo />
          <p className="small muted" style={{ margin: 0 }}>Se você puser e-mail, ele serve só para recuperar a senha e não aparece para ninguém. Toda conta nova começa como Leitor. Veja o que o site guarda na <Link className="wl" href="/privacidade">Política de privacidade</Link>.{aprovacao && ' Sem código de convite, a equipe precisa aprovar a conta antes de você usar o site.'}</p>
        </FormAcao>
      )}
    </div></div>
  );
}

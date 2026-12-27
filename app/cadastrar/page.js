import Link from 'next/link';
import { redirect } from 'next/navigation';
import FormAcao from '../../components/FormAcao';
import { cadastrar } from '../acoes/auth';
import { getViewer } from '../../lib/viewer';
import { supabaseLigado } from '../../lib/supabase/env';

export const metadata = { title: 'Cadastrar' };

export default async function Cadastrar() {
  if (await getViewer()) redirect('/conta');
  return (
    <div className="wrap"><div className="auth card">
      <h1>Criar conta</h1>
      <p className="small muted" style={{ marginTop: 0 }}>Já tem conta? <Link className="wl" href="/entrar">Entrar</Link></p>
      {!supabaseLigado ? <div className="msg erro">O cadastro ainda não foi configurado no site.</div> : (
        <FormAcao acao={cadastrar} botao="Criar conta">
          <label>Nome<input className="input" name="nome" required minLength={2} maxLength={40} autoComplete="nickname" /></label>
          <label>E-mail<input className="input" name="email" type="email" required autoComplete="email" /></label>
          <label>Senha<input className="input" name="senha" type="password" required minLength={8} autoComplete="new-password" /></label>
          <label>Repita a senha<input className="input" name="senha2" type="password" required minLength={8} autoComplete="new-password" /></label>
          <p className="small muted" style={{ margin: 0 }}>O e-mail serve só para recuperar a senha e não aparece no seu perfil. Toda conta nova começa como Leitor.</p>
        </FormAcao>
      )}
    </div></div>
  );
}

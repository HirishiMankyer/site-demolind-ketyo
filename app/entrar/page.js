import Link from 'next/link';
import { destinoSeguro } from '../../lib/destino';
import { redirect } from 'next/navigation';
import FormAcao from '../../components/FormAcao';
import AntiRobo from '../../components/AntiRobo';
import { entrar } from '../acoes/auth';
import { getViewer } from '../../lib/viewer';
import { supabaseLigado } from '../../lib/supabase/env';

export const metadata = { title: 'Entrar' };

const AVISOS = {
  confirmado: 'Seu e-mail foi confirmado. Agora entre com seu e-mail e senha.',
  'link-expirado': 'O link expirou ou foi aberto em outro navegador. Peça um novo em "Esqueci a senha".',
  'conta-apagada': 'Sua conta foi apagada. Obrigado por ter participado!',
  'saiu-de-todos': 'Você saiu da conta em todos os aparelhos. Entre de novo aqui.',
  'precisa-entrar': 'Para ver as wikis, as sessões e a Biblioteca, entre na sua conta ou cadastre-se.'
};

export default async function Entrar({ searchParams }) {
  const sp = await searchParams;
  if (await getViewer()) redirect('/conta');
  return (
    <div className="wrap"><div className="auth card">
      <h1>Entrar</h1>
      <p className="small muted" style={{ marginTop: 0 }}>Ainda não tem conta? <Link className="wl" href="/cadastrar">Cadastre-se</Link></p>
      {sp?.aviso && AVISOS[sp.aviso] && <div className="msg ok" style={{ marginBottom: 12 }}>{AVISOS[sp.aviso]}</div>}
      {!supabaseLigado ? <div className="msg erro">O login ainda não foi configurado no site.</div> : (
        <FormAcao acao={entrar} botao="Entrar" extra={<Link className="small wl" href="/esqueci-senha">Esqueci a senha</Link>}>
          <input type="hidden" name="para" value={destinoSeguro(sp?.para)} />
          <label>E-mail ou nome da conta<input className="input" name="email" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
          <label>Senha<input className="input" name="senha" type="password" required autoComplete="current-password" /></label>
          <AntiRobo />
        </FormAcao>
      )}
    </div></div>
  );
}

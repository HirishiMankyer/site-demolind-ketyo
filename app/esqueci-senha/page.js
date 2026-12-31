import Link from 'next/link';
import FormAcao from '../../components/FormAcao';
import AntiRobo from '../../components/AntiRobo';
import { esqueciSenha } from '../acoes/auth';

export const metadata = { title: 'Esqueci a senha' };

export default function Esqueci() {
  return (
    <div className="wrap"><div className="auth card">
      <h1>Esqueci a senha</h1>
      <p className="small muted" style={{ marginTop: 0 }}>Digite o e-mail da sua conta. Enviaremos um link para criar uma senha nova.</p>
      <FormAcao acao={esqueciSenha} botao="Enviar link" extra={<Link className="small wl" href="/entrar">Voltar</Link>}>
        <label>E-mail ou nome da conta<input className="input" name="email" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
        <AntiRobo />
      </FormAcao>
    </div></div>
  );
}

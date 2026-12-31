import Link from 'next/link';
import FormAcao from '../../components/FormAcao';
import AntiRobo from '../../components/AntiRobo';
import { esqueciSenha, usarGuard } from '../acoes/auth';

export const metadata = { title: 'Esqueci a senha' };

export default function Esqueci() {
  return (
    <div className="wrap"><div className="auth card">
      <h1>Esqueci a senha</h1>
      <p className="small muted" style={{ marginTop: 0 }}>Digite o e-mail ou o nome da sua conta. Se ela tiver e-mail, enviamos um link para criar uma senha nova.</p>
      <FormAcao acao={esqueciSenha} botao="Enviar link" extra={<Link className="small wl" href="/entrar">Voltar</Link>}>
        <label>E-mail ou nome da conta<input className="input" name="email" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
        <AntiRobo />
      </FormAcao>
      <hr style={{ margin: '22px 0', border: 0, borderTop: '1px solid var(--border)' }} />
      <h2 style={{ fontSize: 18, margin: '0 0 4px' }}>🛡 Tenho um código D.K Guard</h2>
      <p className="small muted" style={{ marginTop: 0 }}>Use um dos códigos que você guardou ao criar a conta, ou um que o Narrador gerou para você. Cada código serve uma vez.</p>
      <FormAcao acao={usarGuard} botao="Criar senha nova">
        <label>Nome da conta (ou e-mail)<input className="input" name="conta" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
        <label>Código D.K Guard<input className="input" name="codigo" required maxLength={20} autoComplete="one-time-code" placeholder="XXXXX-XXXXX" style={{ textTransform: 'uppercase', fontFamily: 'monospace' }} /></label>
        <label>Senha nova<input className="input" name="senha" type="password" required minLength={8} autoComplete="new-password" /></label>
        <label>Repita a senha nova<input className="input" name="senha2" type="password" required minLength={8} autoComplete="new-password" /></label>
      </FormAcao>
    </div></div>
  );
}

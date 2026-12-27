import { redirect } from 'next/navigation';
import FormAcao from '../../components/FormAcao';
import { redefinirSenha } from '../acoes/auth';
import { getViewer } from '../../lib/viewer';

export const metadata = { title: 'Nova senha' };

export default async function Redefinir() {
  if (!(await getViewer())) redirect('/entrar?aviso=link-expirado');
  return (
    <div className="wrap"><div className="auth card">
      <h1>Nova senha</h1>
      <FormAcao acao={redefinirSenha} botao="Salvar senha">
        <label>Senha nova<input className="input" name="senha" type="password" required minLength={8} autoComplete="new-password" /></label>
        <label>Repita a senha<input className="input" name="senha2" type="password" required minLength={8} autoComplete="new-password" /></label>
      </FormAcao>
    </div></div>
  );
}

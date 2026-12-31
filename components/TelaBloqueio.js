import { sair } from '../app/acoes/auth';

const quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
const TEXTOS = {
  pendente: ['⏳ Sua conta está esperando aprovação', 'A equipe vai conferir o seu cadastro. Assim que for aprovado, você recebe um aviso e o site inteiro fica liberado.'],
  suspenso: ['⛔ Sua conta está suspensa', 'Você não pode usar o site por enquanto.'],
  banido: ['🚫 Sua conta foi banida', 'Você não pode mais usar o site com esta conta.'],
  manutencao: ['🛠 O site está só para a equipe agora', 'Estamos resolvendo um problema. Volte daqui a pouco.']
};

// Mostrada no lugar do site para quem não pode usá-lo agora
export default function TelaBloqueio({ b, nome }) {
  const [titulo, texto] = TEXTOS[b.tipo];
  return (
    <div className="wrap"><div className="auth card" style={{ textAlign: 'center' }}>
      <h1 style={{ fontSize: 22 }}>{titulo}</h1>
      <p>{texto}</p>
      {b.tipo === 'suspenso' && b.ate && <p><b>Até {quando(b.ate)}.</b></p>}
      {b.motivo && <p className="small muted">Motivo: {b.motivo}</p>}
      <p className="small muted">Conta: {nome}</p>
      <form action={sair}><button className="btn">Sair</button></form>
    </div></div>
  );
}

import Link from 'next/link';

export const metadata = { title: 'Política de privacidade' };

// Página pública (dá para ler antes de criar a conta)
export default function Privacidade() {
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <div className="card privacidade">
        <h1 style={{ fontSize: 24, marginTop: 0 }}>Política de privacidade</h1>
        <p className="small muted">Demolind Ketyo é um site de fãs e jogadores da Light Novel/RPG, mantido pelo Narrador. Esta página explica, em palavras simples, o que o site guarda sobre você e quem vê.</p>

        <h2>O que guardamos</h2>
        <ul>
          <li><b>Conta:</b> o nome da conta, a senha e, <b>só se você quiser</b>, o seu e-mail. A senha fica cifrada e ninguém, nem a equipe, consegue ver. O e-mail serve só para entrar e recuperar a senha; sem ele, você recupera a senha com os códigos D.K Guard (que também ficam cifrados).</li>
          <li><b>Perfil:</b> nome, apelidos, foto, descrição e, se você quiser, a idade.</li>
          <li><b>O que você escreve:</b> mensagens nas sessões, no Chat, comentários, votos em enquetes e denúncias.</li>
          <li><b>Uso do site:</b> quando você esteve on-line, até onde leu cada wiki e capítulo, e quais páginas abriu (para a equipe saber o que é mais lido).</li>
          <li><b>Preferências:</b> avisos, sons, cores e tema.</li>
        </ul>
        <p>O site não pede nem guarda localização, telefone ou documentos. Os serviços que hospedam o site (Supabase e Vercel) registram o endereço de internet (IP) de cada acesso nos registros de segurança deles por alguns dias, para barrar ataques.</p>
        <p>As fontes de letra são servidas pelo próprio site, sem pedir nada ao Google. No cadastro e no login, quando o anti-robô está ligado, a página carrega o Turnstile da Cloudflare, que recebe o endereço de internet (IP) e dados do navegador só para conferir se é uma pessoa de verdade.</p>

        <h2>Quem vê</h2>
        <ul>
          <li><b>Todos os membros logados:</b> nome, apelidos, foto, descrição, cargo e protagonistas, além do que você escreve em lugares abertos (cena das sessões, SC, Chat Público, comentários).</li>
          <li><b>Só você e a equipe (Narrador e editores):</b> a sua idade (a não ser que você escolha mostrá-la), até onde você leu, quando esteve on-line mesmo estando invisível.</li>
          <li><b>Só você e quem está na conversa:</b> as conversas privadas do Chat. As privadas das sessões ficam entre você e o Narrador.</li>
          <li><b>Só você:</b> as suas preferências e notificações. O seu e-mail só aparece para o Narrador, nas cópias de segurança.</li>
          <li>Quem não tem conta não vê nada do site, nem as fotos.</li>
        </ul>

        <h2>Onde os dados ficam</h2>
        <p>No Supabase (banco de dados) e na Vercel (o site), com conexão segura (HTTPS). Uma cópia de segurança é feita todo dia e só o Narrador acessa. Não vendemos nem passamos os seus dados para ninguém, e o site não tem anúncios.</p>

        <h2>Os seus direitos</h2>
        <ul>
          <li><b>Ver e baixar</b> tudo o que guardamos sobre você: em <Link className="wl" href="/conta">Conta › Meus dados › Baixar meus dados</Link>.</li>
          <li><b>Corrigir</b> o seu perfil quando quiser, em Conta — inclusive <b>tirar o seu e-mail</b> e passar a entrar só com o nome.</li>
          <li><b>Apagar</b> a sua conta, em Conta › Meus dados. O perfil, o e-mail e as conversas privadas somem. O que você escreveu nas sessões e no Chat fica, mas sem o seu nome, para não quebrar a história do RPG.</li>
          <li>Qualquer dúvida, fale com o Narrador.</li>
        </ul>

        <h2>Menores de idade</h2>
        <p>Se você tem menos de 18 anos, peça a um responsável para ler esta página com você. A idade é opcional e, por padrão, não aparece para os outros membros.</p>
      </div>
    </div>
  );
}

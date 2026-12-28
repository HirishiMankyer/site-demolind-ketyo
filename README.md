# site-demolind-ketyo
Site Oficial da Light Novel/RPG Demolind Ketyo.

## Etapa 1 — Wiki em .docx

- Cada página da wiki é um arquivo `.docx` em `content/wiki/`. O nome do arquivo é o nome da página (ex.: `Caminho.docx` → `/wiki/caminho`).
- O site lê os estilos do Word: **Título 1** vira a faixa de Seção, **Título 2** a placa de Nome e **Título 3** o Tópico, com as cores do próprio arquivo.
- A primeira linha (estilo Título) é o título da página; a linha "Postada: … · Atualizada: …" logo abaixo dá as datas; a última linha "Categorias: …" dá as categorias.
- Links automáticos: toda vez que o nome de outra página aparece no texto (mesmas maiúsculas e acentos, ou no plural), vira link.
- Modo página e modo livro (uma ou duas páginas), busca dentro da página, prévia ao passar o mouse, tema claro e escuro.

### Como atualizar uma wiki

Pelo site (recomendado): entre com a conta da equipe, abra a página e use **Equipe › Enviar nova versão**. Cada envio vira uma versão numerada no histórico, pode ir como rascunho e pode ser restaurada depois.

Pelo GitHub: trocar o `.docx` em `content/wiki` também funciona para páginas que ainda não receberam versões pelo site.

**Atenção:** este repositório é público. Wikis ocultas (anti-spoiler) e rascunhos devem ser enviados **só pelo site** (Painel da equipe › Wikis › Criar página nova), nunca pelo GitHub.

### Pastas e apelidos

`content/categorias.json` define as pastas da árvore, para onde vai cada categoria e os apelidos (nomes antigos) de cada página.

## Etapa 2 — Contas e equipe

- Cadastro com Nome, E-mail e Senha; recuperação de senha por e-mail. A primeira conta criada vira Narrador; as demais entram como Leitor.
- Perfis (foto, descrição, apelidos, idade; protagonistas e tempo no RPG definidos pelo Narrador).
- Cargos: só o Narrador muda para Jogador ou Editor. Editores corrigem e travam nomes.
- Wikis: estados Publicada / Oculta / Rascunho, nova versão, histórico, restaurar e apelidos.
- Lista de membros on-line (botão "On-line"), com modo invisível e local oculto.
- Banco: `supabase/etapa-2.sql` (rodar uma vez no SQL Editor do Supabase).
- Variáveis no Vercel: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `SUPABASE_SECRET_KEY`.

## Etapa 3 — Leitura, avisos e agenda

- Progresso de leitura por seção (Título 1), nos dois modos, com "continuar de onde parei" e aviso "Atualizada desde sua leitura" mostrando as seções que mudaram.
- Visualizações por página, cargo e período (Painel da equipe › Visualizações) e quem leu cada página (› Leitura).
- Notificações no site (sino) e no celular (aplicativo instalável + push), com preferências por tipo.
- Agenda das sessões (Sessões) com lembretes 1 dia antes, 1 hora antes e no início.
- Banco: `supabase/etapa-3.sql` e depois `supabase/etapa-3-agendador.sql`.

## Etapa 4A — Sessões ao vivo

- Novo capítulo (Narrador): RPG, número único por RPG (sugere o próximo livre), título, protagonistas e tempo máximo de ausência.
- Cena em tempo real: A.N. e A.P., "-" e "--" (ou os botões Encerrar ação e Encerrar turno do grupo), desfazer em 1 minuto (o Narrador pode desfazer depois), ausência, Pausar, Encerrar (com prazo do SC) e entrada/saída de protagonistas.
- Formatação no padrão Discord (**negrito**, *itálico*, ***os dois***) e botões B, I, — e ".
- Chats: SC (todos), SP (protagonistas, Narrador e editores; visível a todos depois) e privado com o Narrador.
- Todas as regras de turno ficam no banco: `supabase/etapa-4a.sql`.

## Etapa 4B — Recursos da sessão

- Objeção/Conclusão (com mensagem marcada opcional e chat só dos participantes).
- Edição de mensagens: as do Narrador valem direto; as dos demais aguardam aprovação, com as diferenças lado a lado (botão Edições).
- "Visto por" em cada mensagem, com data e hora; protagonistas presentes no topo.
- Painel lateral com a wiki e a ficha (página com o nome do protagonista), busca e links que abrem no painel.
- Painéis retráteis, Modo foco, Ocultar links e cores por pessoa.
- Aviso de wiki oculta citada num A.N. (Publicar agora / Depois; pergunta de novo ao pausar e encerrar).
- Banco: `supabase/etapa-4b.sql` (depois do etapa-4a.sql).

## Etapa 5 — Biblioteca

- Todos os capítulos encerrados de cada RPG, em ordem, abrindo no modo livro (marcador, busca, uma ou duas páginas).
- Sem versão revisada, o capítulo mostra o registro da sessão; com o .docx revisado (enviado pelo Narrador na página do capítulo), ele passa a ser o exibido, com histórico e restauração, e as mensagens deixam de poder ser editadas.
- Chats SP e SC junto do capítulo.
- Capítulos só de narração publicados direto (Biblioteca › Publicar capítulo só de narração), com numeração única por RPG.
- Banco: `supabase/etapa-5.sql` (depois do etapa-4b.sql).

## Rodar no computador

```bash
npm install
npm run dev
```

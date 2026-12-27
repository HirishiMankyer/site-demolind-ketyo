# site-demolind-ketyo
Site Oficial da Light Novel/RPG Demolind Ketyo.

## Etapa 1 — Wiki em .docx

- Cada página da wiki é um arquivo `.docx` em `content/wiki/`. O nome do arquivo é o nome da página (ex.: `Caminho.docx` → `/wiki/caminho`).
- O site lê os estilos do Word: **Título 1** vira a faixa de Seção, **Título 2** a placa de Nome e **Título 3** o Tópico, com as cores do próprio arquivo.
- A primeira linha (estilo Título) é o título da página; a linha "Postada: … · Atualizada: …" logo abaixo dá as datas; a última linha "Categorias: …" dá as categorias.
- Links automáticos: toda vez que o nome de outra página aparece no texto (mesmas maiúsculas e acentos, ou no plural), vira link.
- Modo página e modo livro (uma ou duas páginas), busca dentro da página, prévia ao passar o mouse, tema claro e escuro.

### Como atualizar uma wiki (por enquanto)

1. No GitHub, abra a pasta `content/wiki`.
2. Clique em **Add file › Upload files** e envie o `.docx` com o mesmo nome do arquivo antigo.
3. Confirme em **Commit changes**. O Vercel publica a nova versão sozinho em um ou dois minutos.

O histórico de versões de cada arquivo fica no próprio GitHub. O botão "Enviar nova versão" dentro do site chega na etapa 2, junto com o login.

### Pastas e apelidos

`content/categorias.json` define as pastas da árvore, para onde vai cada categoria e os apelidos (nomes antigos) de cada página.

## Rodar no computador

```bash
npm install
npm run dev
```

-- =====================================================================
-- Site Demolind Ketyo — Etapa 5: Biblioteca
-- Versões revisadas (.docx) dos capítulos, capítulos só de narração
-- publicados direto e aviso de capítulo novo.
-- Rode DEPOIS do etapa-4b.sql: SQL Editor › New query › colar › Run.
-- =====================================================================

alter table public.capitulos add column if not exists versao_atual int;

create table if not exists public.capitulo_versoes (
  id           bigint generated always as identity primary key,
  capitulo     bigint not null references public.capitulos (id) on delete cascade,
  numero       int not null,
  arquivo      text not null,          -- caminho no Storage (bucket "capitulos")
  nome_arquivo text not null,
  enviado_por  uuid references public.perfis (id) on delete set null,
  enviado_em   timestamptz not null default now(),
  unique (capitulo, numero)
);

-- Capítulo só de narração: vai direto para a Biblioteca, com o .docx.
create or replace function public.publicar_narracao(p_rpg text, p_numero int, p_titulo text, p_arquivo text, p_nome_arquivo text)
returns bigint language plpgsql security definer set search_path = public as $$
declare novo bigint;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador publica capítulos.'; end if;
  if p_rpg not in ('RPG D.K.', 'RPG P.S.', 'Gaiden') then raise exception 'RPG inválido.'; end if;
  if exists (select 1 from public.capitulos where rpg = p_rpg and numero = p_numero) then
    raise exception 'O capítulo % já existe no %', p_numero, p_rpg;
  end if;
  insert into public.capitulos (rpg, numero, titulo, tipo, estado, protagonistas, criado_por, encerrado_em, revisado, versao_atual)
  values (p_rpg, p_numero, left(coalesce(p_titulo, ''), 160), 'narracao', 'encerrado', '[]', auth.uid(), now(), true, 1)
  returning id into novo;
  insert into public.capitulo_versoes (capitulo, numero, arquivo, nome_arquivo, enviado_por) values (novo, 1, p_arquivo, p_nome_arquivo, auth.uid());
  perform public.notificar_todos('capitulo_novo', 'Novo na Biblioteca: ' || p_rpg || ' · Capítulo ' || p_numero,
    coalesce(nullif(p_titulo, ''), 'Capítulo de narração.'), '/biblioteca/' || novo, auth.uid());
  return novo;
end $$;

-- Versão revisada de um capítulo encerrado: passa a ser a exibida e trava a edição das mensagens.
create or replace function public.registrar_revisao(p_capitulo bigint, p_arquivo text, p_nome_arquivo text)
returns int language plpgsql security definer set search_path = public as $$
declare c public.capitulos; n int;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador envia a versão revisada.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if not found then raise exception 'Capítulo não encontrado.'; end if;
  if c.estado <> 'encerrado' then raise exception 'Encerre o capítulo antes de enviar a versão revisada.'; end if;
  select coalesce(max(numero), 0) + 1 into n from public.capitulo_versoes where capitulo = c.id;
  insert into public.capitulo_versoes (capitulo, numero, arquivo, nome_arquivo, enviado_por) values (c.id, n, p_arquivo, p_nome_arquivo, auth.uid());
  update public.capitulos set versao_atual = n, revisado = true where id = c.id;
  -- edições que ainda esperavam aprovação deixam de valer
  update public.edicoes e set estado = 'recusada', decidida_em = now()
  from public.mensagens m where e.mensagem = m.id and m.capitulo = c.id and e.estado = 'pendente';
  update public.mensagens set edicao_pendente = false where capitulo = c.id and edicao_pendente;
  perform public.notificar_todos('capitulo_novo',
    case when n = 1 then 'Versão revisada: ' else 'Capítulo atualizado: ' end || c.rpg || ' · Capítulo ' || c.numero,
    coalesce(nullif(c.titulo, ''), 'A versão revisada está na Biblioteca.'), '/biblioteca/' || c.id, auth.uid());
  return n;
end $$;

create or replace function public.restaurar_versao_capitulo(p_capitulo bigint, p_numero int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador.'; end if;
  if not exists (select 1 from public.capitulo_versoes where capitulo = p_capitulo and numero = p_numero) then raise exception 'Versão não encontrada.'; end if;
  update public.capitulos set versao_atual = p_numero where id = p_capitulo;
end $$;

-- Encerrar agora também avisa que o capítulo entrou na Biblioteca.
create or replace function public.encerrar_capitulo(p_capitulo bigint, p_sc_minutos int) returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador encerra o capítulo.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if c.estado = 'encerrado' then return; end if;
  if c.objecao_ativa is not null then
    update public.objecoes set aberta = false, concluida_em = now(), concluida_por = auth.uid() where id = c.objecao_ativa;
  end if;
  update public.capitulos set estado = 'encerrado', encerrado_em = now(), pausado_em = null, objecao_ativa = null,
    sc_fecha_em = now() + make_interval(mins => greatest(0, least(coalesce(p_sc_minutos, 0), 43200)))
  where id = c.id;
  insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'cena', 'sistema', auth.uid(), 'Capítulo encerrado pelo Narrador.');
  perform public.notificar_todos('capitulo_novo', 'Novo na Biblioteca: ' || c.rpg || ' · Capítulo ' || c.numero,
    'O registro da sessão já pode ser lido. A versão revisada vem depois.', '/biblioteca/' || c.id, auth.uid());
end $$;

-- ---------- Acesso ----------
alter table public.capitulo_versoes enable row level security;
drop policy if exists "versões de capítulo: todos leem" on public.capitulo_versoes;
create policy "versões de capítulo: todos leem" on public.capitulo_versoes for select using (true);

grant select on public.capitulo_versoes to anon, authenticated;
grant all on public.capitulo_versoes to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

revoke execute on function public.publicar_narracao(text, int, text, text, text) from public, anon;
revoke execute on function public.registrar_revisao(bigint, text, text) from public, anon;
revoke execute on function public.restaurar_versao_capitulo(bigint, int) from public, anon;
grant execute on function public.publicar_narracao(text, int, text, text, text) to authenticated;
grant execute on function public.registrar_revisao(bigint, text, text) to authenticated;
grant execute on function public.restaurar_versao_capitulo(bigint, int) to authenticated;

-- Arquivos dos capítulos: só o Narrador envia; o site lê pelo servidor.
insert into storage.buckets (id, name, public) values ('capitulos', 'capitulos', false) on conflict (id) do nothing;
drop policy if exists "capítulos: Narrador envia arquivos" on storage.objects;
create policy "capítulos: Narrador envia arquivos" on storage.objects for insert to authenticated
  with check (bucket_id = 'capitulos' and public.eh_narrador());
drop policy if exists "capítulos: Narrador lê arquivos" on storage.objects;
create policy "capítulos: Narrador lê arquivos" on storage.objects for select to authenticated
  using (bucket_id = 'capitulos' and public.eh_narrador());

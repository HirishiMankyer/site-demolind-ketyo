-- =====================================================================
-- Site Demolind Ketyo — RPGs novos e Gaidens por personagem
-- A lista passa a ser RPG W.E., RPG P.S., RPG C100 e Gaiden.
-- Tudo que era "RPG D.K." vira "RPG W.E.". Gaidens guardam de qual
-- personagem são, com numeração própria de cada personagem.
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

-- ---------- Lista de RPGs ----------
alter table public.capitulos     drop constraint if exists capitulos_rpg_check;
alter table public.agenda        drop constraint if exists agenda_rpg_check;
alter table public.protagonistas drop constraint if exists protagonistas_rpg_check;

update public.capitulos     set rpg = 'RPG W.E.' where rpg = 'RPG D.K.';
update public.agenda        set rpg = 'RPG W.E.' where rpg = 'RPG D.K.';
update public.protagonistas set rpg = 'RPG W.E.' where rpg = 'RPG D.K.';

alter table public.capitulos     add constraint capitulos_rpg_check     check (rpg in ('RPG W.E.', 'RPG P.S.', 'RPG C100', 'Gaiden'));
alter table public.agenda        add constraint agenda_rpg_check        check (rpg in ('RPG W.E.', 'RPG P.S.', 'RPG C100', 'Gaiden'));
alter table public.protagonistas add constraint protagonistas_rpg_check check (rpg in ('RPG W.E.', 'RPG P.S.', 'RPG C100', 'Gaiden'));

-- ---------- Gaidens ----------
alter table public.capitulos add column if not exists gaiden_de text check (gaiden_de is null or char_length(gaiden_de) <= 60);
alter table public.agenda    add column if not exists gaiden_de text check (gaiden_de is null or char_length(gaiden_de) <= 60);

-- numeração única por RPG (e, no Gaiden, por personagem)
alter table public.capitulos drop constraint if exists capitulos_rpg_numero_key;
create unique index if not exists capitulos_numero_unico on public.capitulos (rpg, coalesce(gaiden_de, ''), numero);

create or replace function public.rotulo_rpg(p_rpg text, p_gaiden text) returns text
language sql immutable as $$ select case when p_rpg = 'Gaiden' and p_gaiden is not null then 'Gaiden de ' || p_gaiden else p_rpg end $$;

-- ---------- Criar capítulo (agora com o personagem do Gaiden) ----------
drop function if exists public.criar_capitulo(text, int, text, jsonb, int);
create or replace function public.criar_capitulo(p_rpg text, p_numero int, p_titulo text, p_protagonistas jsonb, p_ausencia int, p_gaiden text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  novo bigint;
  p jsonb;
  nomes text[] := '{}';
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador cria capítulos.'; end if;
  p_gaiden := case when p_rpg = 'Gaiden' then nullif(btrim(coalesce(p_gaiden, '')), '') end;
  if p_rpg = 'Gaiden' and p_gaiden is null then raise exception 'Diga de qual personagem é o Gaiden.'; end if;
  if exists (select 1 from public.capitulos where rpg = p_rpg and coalesce(gaiden_de, '') = coalesce(p_gaiden, '') and numero = p_numero) then
    raise exception 'O capítulo % já existe no %', p_numero, public.rotulo_rpg(p_rpg, p_gaiden);
  end if;
  if jsonb_typeof(p_protagonistas) <> 'array' or jsonb_array_length(p_protagonistas) = 0 then
    raise exception 'Escolha pelo menos um protagonista. Capítulos só de narração serão publicados direto na Biblioteca.';
  end if;
  for p in select * from jsonb_array_elements(p_protagonistas) loop
    if not exists (select 1 from public.perfis where id = (p ->> 'perfil')::uuid and (p ->> 'nome') = any(protagonistas)) then
      raise exception 'O protagonista % não pertence ao jogador escolhido.', p ->> 'nome';
    end if;
    nomes := nomes || (p ->> 'nome');
  end loop;
  insert into public.capitulos (rpg, gaiden_de, numero, titulo, protagonistas, ausencia_min, criado_por, turno)
  values (p_rpg, p_gaiden, p_numero, left(coalesce(p_titulo, ''), 160), p_protagonistas, coalesce(p_ausencia, 30), auth.uid(), 'narrador')
  returning id into novo;
  insert into public.mensagens (capitulo, canal, tipo, autor, texto)
  values (novo, 'cena', 'sistema', auth.uid(), 'Capítulo aberto. Protagonistas: ' || array_to_string(nomes, ', ') || '.');
  perform public.notificar_todos('lembrete_sessao', 'Sessão ao vivo: ' || public.rotulo_rpg(p_rpg, p_gaiden) || ' · Capítulo ' || p_numero,
    coalesce(nullif(p_titulo, ''), 'O capítulo começou.'), '/sessoes/' || novo, auth.uid());
  return novo;
end $$;


-- ---------- Capítulo só de narração (agora com o personagem do Gaiden) ----------
drop function if exists public.publicar_narracao(text, int, text, text, text);
create or replace function public.publicar_narracao(p_rpg text, p_numero int, p_titulo text, p_arquivo text, p_nome_arquivo text, p_gaiden text)
returns bigint language plpgsql security definer set search_path = public as $$
declare novo bigint;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador publica capítulos.'; end if;
  if p_rpg not in ('RPG W.E.', 'RPG P.S.', 'RPG C100', 'Gaiden') then raise exception 'RPG inválido.'; end if;
  p_gaiden := case when p_rpg = 'Gaiden' then nullif(btrim(coalesce(p_gaiden, '')), '') end;
  if p_rpg = 'Gaiden' and p_gaiden is null then raise exception 'Diga de qual personagem é o Gaiden.'; end if;
  if exists (select 1 from public.capitulos where rpg = p_rpg and coalesce(gaiden_de, '') = coalesce(p_gaiden, '') and numero = p_numero) then
    raise exception 'O capítulo % já existe no %', p_numero, public.rotulo_rpg(p_rpg, p_gaiden);
  end if;
  insert into public.capitulos (rpg, gaiden_de, numero, titulo, tipo, estado, protagonistas, criado_por, encerrado_em, revisado, versao_atual)
  values (p_rpg, p_gaiden, p_numero, left(coalesce(p_titulo, ''), 160), 'narracao', 'encerrado', '[]', auth.uid(), now(), true, 1)
  returning id into novo;
  insert into public.capitulo_versoes (capitulo, numero, arquivo, nome_arquivo, enviado_por) values (novo, 1, p_arquivo, p_nome_arquivo, auth.uid());
  perform public.notificar_todos('capitulo_novo', 'Novo na Biblioteca: ' || public.rotulo_rpg(p_rpg, p_gaiden) || ' · Capítulo ' || p_numero,
    coalesce(nullif(p_titulo, ''), 'Capítulo de narração.'), '/biblioteca/' || novo, auth.uid());
  return novo;
end $$;

revoke execute on function public.criar_capitulo(text, int, text, jsonb, int, text) from public, anon;
revoke execute on function public.publicar_narracao(text, int, text, text, text, text) from public, anon;
grant execute on function public.criar_capitulo(text, int, text, jsonb, int, text) to authenticated;
grant execute on function public.publicar_narracao(text, int, text, text, text, text) to authenticated;

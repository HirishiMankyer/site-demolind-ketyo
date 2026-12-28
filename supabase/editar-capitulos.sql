-- =====================================================================
-- Site Demolind Ketyo — Editar e excluir capítulos
-- O Narrador corrige RPG, personagem do Gaiden, número e título, exclui
-- capítulos e exclui versões revisadas.
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

create or replace function public.editar_capitulo(p_id bigint, p_rpg text, p_gaiden text, p_numero int, p_titulo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador edita capítulos.'; end if;
  if p_rpg not in ('RPG W.E.', 'RPG P.S.', 'RPG C100', 'Gaiden') then raise exception 'RPG inválido.'; end if;
  if coalesce(p_numero, 0) < 1 then raise exception 'Número inválido.'; end if;
  p_gaiden := case when p_rpg = 'Gaiden' then nullif(btrim(coalesce(p_gaiden, '')), '') end;
  if p_rpg = 'Gaiden' and p_gaiden is null then raise exception 'Diga de qual personagem é o Gaiden.'; end if;
  if exists (select 1 from public.capitulos where id <> p_id and rpg = p_rpg and coalesce(gaiden_de, '') = coalesce(p_gaiden, '') and numero = p_numero) then
    raise exception 'O capítulo % já existe no %', p_numero, public.rotulo_rpg(p_rpg, p_gaiden);
  end if;
  update public.capitulos set rpg = p_rpg, gaiden_de = p_gaiden, numero = p_numero, titulo = left(coalesce(p_titulo, ''), 160) where id = p_id;
  if not found then raise exception 'Capítulo não encontrado.'; end if;
end $$;

-- Exclui o capítulo com tudo dele (mensagens, chats, versões). Devolve os arquivos para apagar do Storage.
create or replace function public.excluir_capitulo(p_id bigint) returns text[]
language plpgsql security definer set search_path = public as $$
declare arquivos text[];
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador exclui capítulos.'; end if;
  select coalesce(array_agg(arquivo), '{}') into arquivos from public.capitulo_versoes where capitulo = p_id;
  delete from public.capitulos where id = p_id;
  if not found then raise exception 'Capítulo não encontrado.'; end if;
  return arquivos;
end $$;

-- Exclui uma versão revisada. Se for a atual, passa a valer a anterior (ou o registro da sessão).
create or replace function public.excluir_versao_capitulo(p_capitulo bigint, p_numero int) returns text
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; arq text; outra int;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  select arquivo into arq from public.capitulo_versoes where capitulo = p_capitulo and numero = p_numero;
  if arq is null then raise exception 'Versão não encontrada.'; end if;
  select max(numero) into outra from public.capitulo_versoes where capitulo = p_capitulo and numero <> p_numero;
  if outra is null and c.tipo = 'narracao' then raise exception 'É a única versão deste capítulo de narração. Para tirá-lo da Biblioteca, exclua o capítulo.'; end if;
  delete from public.capitulo_versoes where capitulo = p_capitulo and numero = p_numero;
  if c.versao_atual = p_numero then
    update public.capitulos set versao_atual = outra, revisado = outra is not null where id = p_capitulo;
  end if;
  return arq;
end $$;

revoke execute on function public.editar_capitulo(bigint, text, text, int, text) from public, anon;
revoke execute on function public.excluir_capitulo(bigint) from public, anon;
revoke execute on function public.excluir_versao_capitulo(bigint, int) from public, anon;
grant execute on function public.editar_capitulo(bigint, text, text, int, text) to authenticated;
grant execute on function public.excluir_capitulo(bigint) to authenticated;
grant execute on function public.excluir_versao_capitulo(bigint, int) to authenticated;

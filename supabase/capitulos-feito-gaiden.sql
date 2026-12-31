-- =====================================================================
-- 1) Cada capítulo diz como foi feito: "sessão" (com protagonistas, ao vivo)
--    ou "narrado" (sem a presença ativa de protagonistas, fora da sessão).
-- 2) Gaiden pode não ter protagonista: a sessão funciona só com o Narrador.
-- (rodar depois do gaiden.sql)
-- =====================================================================

alter table public.capitulos add column if not exists feito_como text check (feito_como in ('sessao', 'narrado'));
update public.capitulos set feito_como = case when tipo = 'narracao' then 'narrado' else 'sessao' end where feito_como is null;
alter table public.capitulos alter column feito_como set default 'sessao';

create or replace function public.definir_feito_como(p_capitulo bigint, p_valor text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador.'; end if;
  if p_valor not in ('sessao', 'narrado') then raise exception 'Escolha "Sessão" ou "Narrado".'; end if;
  update public.capitulos set feito_como = p_valor where id = p_capitulo;
end $$;
revoke execute on function public.definir_feito_como(bigint, text) from public, anon;
grant execute on function public.definir_feito_como(bigint, text) to authenticated;

-- capítulo publicado direto como narração já nasce "narrado"
create or replace function public.feito_como_padrao() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' and new.tipo = 'narracao' then new.feito_como := 'narrado'; end if;
  return new;
end $$;
drop trigger if exists antes_feito_como on public.capitulos;
create trigger antes_feito_como before insert on public.capitulos for each row execute function public.feito_como_padrao();

-- Gaiden sem protagonista
do $$
declare d text; novo text;
begin
  d := pg_get_functiondef('public.criar_capitulo(text, int, text, jsonb, int, text)'::regprocedure);
  novo := replace(d, 'if jsonb_typeof(p_protagonistas) <> ''array'' or jsonb_array_length(p_protagonistas) = 0 then',
                     'if jsonb_typeof(p_protagonistas) <> ''array'' or (jsonb_array_length(p_protagonistas) = 0 and p_rpg <> ''Gaiden'') then');
  novo := replace(novo, '''Capítulo aberto. Protagonistas: '' || array_to_string(nomes, '', '') || ''.''',
                        'case when cardinality(nomes) = 0 then ''Capítulo aberto, só com o Narrador.'' else ''Capítulo aberto. Protagonistas: '' || array_to_string(nomes, '', '') || ''.'' end');
  if novo = d and position('p_rpg <> ''Gaiden''' in d) = 0 then raise exception 'Não encontrei a regra dos protagonistas no criar_capitulo.'; end if;
  if novo <> d then execute novo; end if;
end $$;

-- Sem protagonista, o "-" do Narrador não passa a vez (não há para quem passar)
do $$
declare d text; novo text;
begin
  d := pg_get_functiondef('public.enviar_mensagem(bigint, text, text, text, uuid)'::regprocedure);
  if position('cardinality(jogadores) > 0 then update public.capitulos set turno = ''jogadores''' in d) > 0 then return; end if;
  novo := replace(d, 'update public.capitulos set turno = ''jogadores'', turno_aberto_em = now(), ausencia_desde = now() where id = c.id;',
                     'if cardinality(jogadores) > 0 then update public.capitulos set turno = ''jogadores'', turno_aberto_em = now(), ausencia_desde = now() where id = c.id; end if;');
  if novo = d then raise exception 'Não encontrei a passagem de vez no enviar_mensagem.'; end if;
  execute novo;
end $$;

notify pgrst, 'reload schema';

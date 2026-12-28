-- =====================================================================
-- Site Demolind Ketyo — Aba Protagonistas
-- Cadastro dos protagonistas (RPG, jogador que controla, ficha) com
-- limite de 3 por jogador. A lista de protagonistas de cada membro passa
-- a vir daqui. Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

create table if not exists public.protagonistas (
  id           bigint generated always as identity primary key,
  nome         text not null unique check (char_length(btrim(nome)) between 1 and 60),
  rpg          text not null check (rpg in ('RPG D.K.', 'RPG P.S.', 'Gaiden')),
  jogador      uuid references public.perfis (id) on delete set null,
  ativo        boolean not null default true,       -- false = ex-protagonista
  wiki         text,                                -- página da ficha (vazio = a página com o mesmo nome)
  introducao   text not null default '' check (char_length(introducao) <= 1500), -- opcional; vazio = vem da wiki
  no_rpg_desde date,
  criado_em    timestamptz not null default now()
);

-- No máximo 3 protagonistas ativos por jogador.
create or replace function public.conferir_protagonista() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.nome := btrim(new.nome);
  if new.jogador is not null and new.ativo and (
    select count(*) from public.protagonistas where jogador = new.jogador and ativo and id is distinct from new.id
  ) >= 3 then
    raise exception 'Um jogador controla no máximo 3 protagonistas.';
  end if;
  if new.jogador is not null and new.no_rpg_desde is null then new.no_rpg_desde := current_date; end if;
  return new;
end $$;

drop trigger if exists antes_de_gravar_protagonista on public.protagonistas;
create trigger antes_de_gravar_protagonista before insert or update on public.protagonistas
  for each row execute function public.conferir_protagonista();

-- Mantém a lista de protagonistas de cada membro igual à desta aba.
-- Um Leitor que recebe um protagonista vira Jogador.
create or replace function public.sincronizar_protagonistas(p uuid) returns void
language plpgsql security definer set search_path = public as $$
declare nomes text[];
begin
  if p is null then return; end if;
  select coalesce(array_agg(nome order by nome), '{}') into nomes from public.protagonistas where jogador = p and ativo;
  perform set_config('dk.sync', '1', true);
  update public.perfis set protagonistas = nomes,
    cargo = case when cargo = 'leitor' and cardinality(nomes) > 0 then 'jogador'::public.cargo else cargo end,
    no_rpg_desde = case when cardinality(nomes) > 0 then coalesce(no_rpg_desde, current_date) else no_rpg_desde end
  where id = p and protagonistas is distinct from nomes;
  perform set_config('dk.sync', '', true);
end $$;

create or replace function public.depois_de_gravar_protagonista() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform public.sincronizar_protagonistas(old.jogador); end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.jogador is distinct from old.jogador) then perform public.sincronizar_protagonistas(new.jogador); end if;
  return null;
end $$;

drop trigger if exists depois_de_gravar_protagonista on public.protagonistas;
create trigger depois_de_gravar_protagonista after insert or update or delete on public.protagonistas
  for each row execute function public.depois_de_gravar_protagonista();

-- Regras do perfil (agora os protagonistas só mudam pela aba Protagonistas).
create or replace function public.conferir_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  narrador boolean := public.eh_narrador();
  equipe boolean := public.eh_equipe();
begin
  if eu is null then return new; end if; -- SQL Editor / servidor

  -- Ninguém vira ou deixa de ser Narrador pelo site.
  if new.cargo is distinct from old.cargo and (old.cargo = 'narrador' or new.cargo = 'narrador') then
    raise exception 'O cargo de Narrador não pode ser alterado pelo site.';
  end if;

  -- Protagonistas: só pela aba Protagonistas (que sincroniza esta lista).
  if new.protagonistas is distinct from old.protagonistas and coalesce(current_setting('dk.sync', true), '') <> '1' then
    raise exception 'Os protagonistas são definidos na aba Protagonistas.';
  end if;

  -- Cargo, protagonistas e tempo no RPG: só o Narrador.
  if not narrador and (new.cargo is distinct from old.cargo
      or new.protagonistas is distinct from old.protagonistas
      or new.no_rpg_desde is distinct from old.no_rpg_desde) then
    raise exception 'Só o Narrador altera cargo, protagonistas e tempo no RPG.';
  end if;

  if eu = old.id then
    -- O próprio membro: não destrava o nome nem troca nome travado.
    if not equipe and new.nome_travado is distinct from old.nome_travado then
      raise exception 'Só o Narrador ou um editor libera o nome.';
    end if;
    if not equipe and old.nome_travado and new.nome is distinct from old.nome then
      raise exception 'Seu nome está travado. Peça a um editor ou ao Narrador para liberar.';
    end if;
  else
    -- A equipe editando outra pessoa: só nome, trava e (Narrador) cargo/protagonistas/tempo.
    if new.descricao is distinct from old.descricao or new.foto_url is distinct from old.foto_url
       or new.apelidos is distinct from old.apelidos or new.idade is distinct from old.idade
       or new.tema is distinct from old.tema then
      raise exception 'Esses campos só o próprio membro edita.';
    end if;
    if new.nome is distinct from old.nome then
      insert into public.nomes_alterados (perfil, nome_anterior, nome_novo, alterado_por)
      values (old.id, old.nome, new.nome, eu);
      new.nome_travado := true; -- depois da edição, o nome fica travado
    end if;
  end if;
  return new;
end $$;


-- Protagonistas que já estavam nos perfis entram no cadastro (RPG D.K.; dá para mudar depois).
insert into public.protagonistas (nome, rpg, jogador, no_rpg_desde)
select distinct on (n) n, 'RPG D.K.', p.id, p.no_rpg_desde
from public.perfis p, unnest(p.protagonistas) n
where btrim(n) <> ''
on conflict (nome) do nothing;

-- ---------- Acesso ----------
alter table public.protagonistas enable row level security;
drop policy if exists "protagonistas: todos veem" on public.protagonistas;
create policy "protagonistas: todos veem" on public.protagonistas for select using (true);
drop policy if exists "protagonistas: Narrador cadastra" on public.protagonistas;
create policy "protagonistas: Narrador cadastra" on public.protagonistas for insert with check (public.eh_narrador());
drop policy if exists "protagonistas: Narrador altera" on public.protagonistas;
create policy "protagonistas: Narrador altera" on public.protagonistas for update using (public.eh_narrador()) with check (public.eh_narrador());
drop policy if exists "protagonistas: Narrador apaga" on public.protagonistas;
create policy "protagonistas: Narrador apaga" on public.protagonistas for delete using (public.eh_narrador());

grant select on public.protagonistas to anon, authenticated;
grant insert, update, delete on public.protagonistas to authenticated;
grant all on public.protagonistas to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
revoke execute on function public.sincronizar_protagonistas(uuid) from public, anon, authenticated;

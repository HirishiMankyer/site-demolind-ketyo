-- Mundo (etapa 1): lugares navegáveis, visitas e imagens.
-- Lugares em camadas (cidade › bairro › rua › edifício › sala). Cada lugar nasce como rascunho:
-- só o Narrador e os editores veem até publicar.

create table if not exists public.mundo_locais (
  id            bigint generated always as identity primary key,
  pai           bigint references public.mundo_locais (id) on delete restrict,
  nome          text not null check (length(trim(nome)) between 1 and 80),
  tipo          text not null default 'lugar' check (tipo in ('planeta', 'regiao', 'cidade', 'bairro', 'rua', 'edificio', 'sala', 'lugar')),
  descricao     text not null default '' check (length(descricao) <= 6000),
  cor           text not null default 'roxo' check (cor in ('roxo', 'verde-agua', 'coral', 'rosa', 'azul', 'verde', 'ambar', 'cinza')),
  icone         text not null default '' check (length(icone) <= 8),
  forma         jsonb,                     -- área no mapa do lugar de cima: [[x,y], …] em 0..1000 × 0..700
  imagem        text,                      -- caminho no Storage (bucket mundo), opcional
  wiki          text check (wiki is null or wiki ~ '^[a-z0-9-]{1,120}$'),
  ordem         int not null default 0,
  estado        text not null default 'rascunho' check (estado in ('rascunho', 'publicado')),
  criado_por    uuid references public.perfis (id) on delete set null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists mundo_locais_pai on public.mundo_locais (pai, ordem);
alter table public.mundo_locais enable row level security;

drop policy if exists "mundo: publicados para membros, tudo para a equipe" on public.mundo_locais;
create policy "mundo: publicados para membros, tudo para a equipe" on public.mundo_locais for select to authenticated
  using (estado = 'publicado' or public.eh_equipe());
drop policy if exists "mundo: equipe cria" on public.mundo_locais;
create policy "mundo: equipe cria" on public.mundo_locais for insert to authenticated with check (public.eh_equipe());
drop policy if exists "mundo: equipe edita" on public.mundo_locais;
create policy "mundo: equipe edita" on public.mundo_locais for update to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
drop policy if exists "mundo: equipe apaga" on public.mundo_locais;
create policy "mundo: equipe apaga" on public.mundo_locais for delete to authenticated using (public.eh_equipe());
drop policy if exists "conta ativa" on public.mundo_locais;
create policy "conta ativa" on public.mundo_locais as restrictive for all to authenticated
  using ((select public.conta_ativa())) with check ((select public.conta_ativa()));
revoke all on public.mundo_locais from anon;
grant select, insert, update, delete on public.mundo_locais to authenticated;

create or replace function public.mundo_tocar() returns trigger language plpgsql set search_path = public as $$
begin new.atualizado_em := now(); return new; end $$;
drop trigger if exists mundo_tocar on public.mundo_locais;
create trigger mundo_tocar before update on public.mundo_locais for each row execute function public.mundo_tocar();

-- um lugar não pode ficar dentro de si mesmo (nem de um filho dele)
create or replace function public.mundo_sem_ciclo() returns trigger language plpgsql set search_path = public as $$
declare atual bigint := new.pai; passos int := 0;
begin
  while atual is not null loop
    if atual = new.id then raise exception 'Um lugar não pode ficar dentro dele mesmo.'; end if;
    select pai into atual from public.mundo_locais where id = atual;
    passos := passos + 1;
    if passos > 50 then raise exception 'Camadas demais.'; end if;
  end loop;
  return new;
end $$;
drop trigger if exists mundo_sem_ciclo on public.mundo_locais;
create trigger mundo_sem_ciclo before insert or update of pai on public.mundo_locais for each row execute function public.mundo_sem_ciclo();

drop trigger if exists z_registrar on public.mundo_locais;
create trigger z_registrar after update or delete on public.mundo_locais for each row
  execute function public.registrar_mudanca('nome', 'estado', 'pai', 'tipo');

-- visitas: quais lugares cada membro já conheceu (a primeira vez conta para experiência nas próximas etapas)
create table if not exists public.mundo_visitas (
  perfil     uuid   not null references public.perfis (id) on delete cascade,
  local      bigint not null references public.mundo_locais (id) on delete cascade,
  primeira_em timestamptz not null default now(),
  primary key (perfil, local)
);
alter table public.mundo_visitas enable row level security;
drop policy if exists "visitas do mundo: as próprias" on public.mundo_visitas;
create policy "visitas do mundo: as próprias" on public.mundo_visitas for select to authenticated using (perfil = auth.uid() or public.eh_equipe());
drop policy if exists "visitas do mundo: marcar a própria" on public.mundo_visitas;
create policy "visitas do mundo: marcar a própria" on public.mundo_visitas for insert to authenticated with check (perfil = auth.uid());
drop policy if exists "visitas do mundo: zerar as próprias" on public.mundo_visitas;
create policy "visitas do mundo: zerar as próprias" on public.mundo_visitas for delete to authenticated using (perfil = auth.uid());
drop policy if exists "conta ativa" on public.mundo_visitas;
create policy "conta ativa" on public.mundo_visitas as restrictive for all to authenticated
  using ((select public.conta_ativa())) with check ((select public.conta_ativa()));
revoke all on public.mundo_visitas from anon;
grant select, insert, delete on public.mundo_visitas to authenticated;

-- imagens dos lugares (privadas: o site entrega só a quem pode ver o lugar)
insert into storage.buckets (id, name, public) values ('mundo', 'mundo', false) on conflict (id) do nothing;
notify pgrst, 'reload schema';

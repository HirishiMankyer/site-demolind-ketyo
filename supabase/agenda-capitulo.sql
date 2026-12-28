-- Sessão marcada com número e título do capítulo, ligada ao capítulo ao vivo.
alter table public.agenda add column if not exists numero int check (numero is null or numero > 0);
alter table public.agenda add column if not exists titulo_capitulo text check (titulo_capitulo is null or char_length(titulo_capitulo) <= 160);
alter table public.agenda add column if not exists capitulo bigint references public.capitulos(id) on delete set null;
notify pgrst, 'reload schema';

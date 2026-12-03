-- SPEC 06 — Leaderboard real en Supabase

-- Catálogo mínimo: la fuente de textos y portadas sigue siendo lib/data.ts
create table public.games (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  title text not null check (char_length(title) between 1 and 40),
  created_at timestamptz not null default now()
);

insert into public.games (id, title) values
  ('asteroids', 'ASTEROIDS'),
  ('bloque-buster', 'BLOQUE BUSTER'),
  ('caida', 'CAÍDA'),
  ('serpentina', 'SERPENTINA'),
  ('gloton', 'GLOTÓN'),
  ('invasores', 'INVASORES'),
  ('rocas', 'ROCAS'),
  ('ranaria', 'RANARIA'),
  ('duelo-pixel', 'DUELO PIXEL');

create table public.scores (
  id bigint generated always as identity primary key,
  game_id text not null references public.games (id) on delete cascade,
  name text not null check (name ~ '^[A-Z0-9_]{1,10}$'),
  score integer not null check (score between 1 and 10000000),
  created_at timestamptz not null default now()
);

create index scores_game_score_idx
  on public.scores (game_id, score desc, created_at asc);

alter table public.games enable row level security;
alter table public.scores enable row level security;

create policy "games: lectura pública" on public.games
  for select to anon, authenticated using (true);

create policy "scores: lectura pública" on public.scores
  for select to anon, authenticated using (true);

create policy "scores: inserción anónima" on public.scores
  for insert to anon, authenticated with check (true); -- la validación la hacen los CHECK

-- Sin políticas de update ni delete: nadie puede modificar ni borrar desde la API.

-- ---------------------------------------------------------------------------
-- Funciones de lectura
-- Criterio de ranking: por cada name, la fila con mayor score (empate → menor
-- created_at); después score desc, created_at asc y rank = row_number().
-- ---------------------------------------------------------------------------

-- Mejor marca por nombre; empate → gana la más antigua.
create or replace function public.leaderboard(p_game_id text, p_limit integer)
returns table (rank bigint, name text, score integer, created_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    row_number() over (order by b.score desc, b.created_at asc) as rank,
    b.name,
    b.score,
    b.created_at
  from (
    select distinct on (s.name) s.name, s.score, s.created_at
    from public.scores s
    where s.game_id = p_game_id
    order by s.name, s.score desc, s.created_at asc
  ) b
  order by b.score desc, b.created_at asc
  limit greatest(p_limit, 0);
$$;

revoke execute on function public.leaderboard(text, integer) from public;
grant execute on function public.leaderboard(text, integer) to anon, authenticated;

-- Récord y número de puntuaciones guardadas. Sin filas → best null, plays 0.
create or replace function public.game_stats(p_game_id text)
returns table (best integer, plays bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select max(s.score) as best, count(*) as plays
  from public.scores s
  where s.game_id = p_game_id;
$$;

revoke execute on function public.game_stats(text) from public;
grant execute on function public.game_stats(text) to anon, authenticated;

-- Mejor marca de un nombre y su puesto en el ranking (mismo criterio que leaderboard).
-- Sin filas para ese nombre → cero filas.
create or replace function public.player_best(p_game_id text, p_name text)
returns table (rank bigint, score integer, created_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.rank, r.score, r.created_at
  from (
    select
      row_number() over (order by b.score desc, b.created_at asc) as rank,
      b.name,
      b.score,
      b.created_at
    from (
      select distinct on (s.name) s.name, s.score, s.created_at
      from public.scores s
      where s.game_id = p_game_id
      order by s.name, s.score desc, s.created_at asc
    ) b
  ) r
  where r.name = p_name;
$$;

revoke execute on function public.player_best(text, text) from public;
grant execute on function public.player_best(text, text) to anon, authenticated;

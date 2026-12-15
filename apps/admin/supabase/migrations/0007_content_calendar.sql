-- ════════════════════════════════════════════════════════════════════
-- Calendario de contenido (Instagram / TikTok)
-- Fecha y hora van separadas y en hora de Colombia: una idea puede no
-- tener fecha (banco de ideas) o tener fecha sin hora definida.
-- ════════════════════════════════════════════════════════════════════

create table content_posts (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  title           text not null,
  network         text not null default 'ambas' check (network in ('instagram', 'tiktok', 'ambas')),
  format          text not null default 'reel' check (format in ('reel', 'carrusel', 'historia', 'post', 'live')),
  pillar          text check (pillar in ('ensenar', 'prueba', 'oferta', 'opinion', 'historia')),
  status          text not null default 'idea' check (status in ('idea', 'guion', 'produccion', 'programado', 'publicado')),

  scheduled_date  date,
  scheduled_time  time,

  hook            text,   -- la frase del primer segundo
  script          text,   -- guion, slides o notas de grabación
  caption         text,   -- texto de la publicación
  published_url   text check (published_url is null or published_url ~ '^https://')
);

create index content_posts_date_idx on content_posts (scheduled_date, scheduled_time);
create index content_posts_backlog_idx on content_posts (created_at desc) where scheduled_date is null;

create trigger content_posts_updated_at before update on content_posts
  for each row execute function set_updated_at();

alter table content_posts enable row level security;
create policy "admin full access" on content_posts
  for all to authenticated using (true) with check (true);

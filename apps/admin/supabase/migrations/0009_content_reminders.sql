-- Recordatorios del calendario de contenido (posts e historias)
--
-- 1) Cada publicación recuerda para qué fecha/hora ya se avisó. Si la mueves de día
--    u hora, la clave cambia y el aviso vuelve a salir para el nuevo horario.
alter table content_posts
  add column if not exists reminded_for text,  -- aviso «en 30 min» (o «es hora») ya enviado para «AAAA-MM-DD HH:MM»
  add column if not exists followup_for text;  -- aviso «¿ya lo publicaste?» ya enviado para esa misma clave

-- 2) Programador: Supabase llama al admin cada 10 minutos (Vercel Hobby solo permite
--    crons diarios). El secreto se guarda en Vault; créalo aparte, NO en este archivo:
--      select vault.create_secret('<CRON_SECRET>', 'cron_secret');
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('content-reminders')
where exists (select 1 from cron.job where jobname = 'content-reminders');

select cron.schedule(
  'content-reminders',
  '*/10 * * * *',
  $$
  select net.http_get(
    url := 'https://admin.juantapias.dev/api/cron/content',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    timeout_milliseconds := 30000
  );
  $$
);

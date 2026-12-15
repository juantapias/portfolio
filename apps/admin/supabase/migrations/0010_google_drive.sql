-- Google Drive como almacenamiento de las imágenes y videos del calendario de contenido
--
-- 1) Nueva integración «google_drive» (OAuth con el permiso drive.file: el admin solo
--    ve los archivos y carpetas que él mismo crea en tu Drive).
alter table integrations drop constraint if exists integrations_provider_check;
alter table integrations
  add constraint integrations_provider_check check (provider in ('instagram', 'tiktok', 'google_drive'));

-- Datos propios de cada integración (p. ej. el id de la carpeta raíz «Tapias · Contenido»)
alter table integrations add column if not exists settings jsonb not null default '{}';

-- 2) Cada publicación guarda su carpeta en Drive y cuántos archivos tiene (para el 📎 del calendario)
alter table content_posts
  add column if not exists drive_folder_id text,
  add column if not exists media_count int not null default 0;

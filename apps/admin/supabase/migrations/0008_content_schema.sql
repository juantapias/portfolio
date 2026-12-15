-- ════════════════════════════════════════════════════════════════════
-- Calendario de contenido: campos del esquema de publicaciones
-- (exportar-calendario.py → diciembre-2026.json). Todo opcional: las
-- publicaciones creadas a mano siguen funcionando igual.
-- ════════════════════════════════════════════════════════════════════

alter table content_posts
  -- Identidad: el `id` del esquema. Al reimportar se actualiza en vez de duplicar
  add column external_id     text unique,
  add column source_file     text,                 -- `archivo`: el MD de origen
  add column timezone        text not null default 'America/Bogota',

  -- Qué es
  add column series          text,
  add column episode         integer,
  add column format_detail   text,
  add column formula         text,                 -- fórmula del gancho (#13 …)
  add column duration        text,
  add column duration_sec    integer,

  -- Objetivo
  add column cta             text,                 -- `pedido`
  add column measure         text,                 -- `se_mide_por`
  add column audience        text,                 -- `para_quien`
  add column reference       text,                 -- guion base en otro archivo
  add column notes           text,                 -- markdown

  -- Gancho y guion (hook = gancho principal; script = guion_completo)
  add column hook_variants   jsonb not null default '[]',   -- [{etiqueta, principal, texto}]
  add column hook_notes      text,
  add column beats           jsonb not null default '[]',   -- [{tiempo, voz, en_pantalla…}] flexible
  add column script_notes    text,
  add column shots           jsonb not null default '[]',   -- `que_grabar`: [texto]
  add column other_sections  jsonb not null default '[]',   -- [{titulo, markdown, tabla}]

  -- Publicar
  add column hashtags        text[] not null default '{}',
  add column checklist       jsonb not null default '[]',   -- `antes_de_publicar`: [{tarea, hecho}]
  add column caption_tiktok  text,                          -- por si luego el caption cambia por red

  -- El objeto importado completo: campos que vendrán (portada, video, métricas) no se pierden
  add column raw             jsonb;

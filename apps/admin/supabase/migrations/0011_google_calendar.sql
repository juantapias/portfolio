-- Google Calendar: videollamadas agendadas desde /videollamada/

-- 1) Nueva integración «google_calendar»
alter table integrations drop constraint if exists integrations_provider_check;
alter table integrations
  add constraint integrations_provider_check
  check (provider in ('instagram', 'tiktok', 'google_drive', 'google_calendar'));

-- 2) Reserva de cada hora. La clave primaria impide que dos personas tomen la misma a la vez.
create table call_bookings (
  slot        timestamptz primary key,
  event_id    text not null unique,
  email       text not null,
  created_at  timestamptz not null default now()
);
create index call_bookings_email_idx on call_bookings (email, slot);

-- Sin políticas: solo la usa el servidor con SUPABASE_SECRET_KEY
alter table call_bookings enable row level security;

-- Google Calendar push channels, one row per app variant and user.
--
-- SHARED DATABASE: several variants of the app (Vercel, Railway, ...) use this Supabase
-- project. The older google_calendar_channels table keys channels by user only, so two
-- variants connected to the same Google account would overwrite each other's channel. The
-- Vercel variant keeps using that table unchanged; newer variants keep their channels here,
-- named by `app` (e.g. 'railway'). Their connections live in app_user_connections under
-- their own connector_id (e.g. 'google_calendar_railway'), which needs no schema change.
--
-- Only the server (service_role) reads and writes this table. RLS is on with no policies on
-- purpose: anon and authenticated get no grants and no rows.

CREATE TABLE public.google_calendar_channels_by_app (
  app text NOT NULL CHECK (app ~ '^[a-z][a-z0-9_-]{0,31}$'),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL UNIQUE,
  resource_id text NOT NULL,
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  checking_since timestamptz,
  check_again boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (app, user_id)
);
CREATE INDEX google_calendar_channels_by_app_user_id_idx ON public.google_calendar_channels_by_app (user_id);
CREATE INDEX google_calendar_channels_by_app_expires_idx ON public.google_calendar_channels_by_app (app, expires_at);

REVOKE ALL ON public.google_calendar_channels_by_app FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.google_calendar_channels_by_app TO service_role;
ALTER TABLE public.google_calendar_channels_by_app ENABLE ROW LEVEL SECURITY;

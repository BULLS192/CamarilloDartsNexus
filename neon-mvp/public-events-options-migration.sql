-- Additive options; source link may be absent for manual announcements.
ALTER TABLE nexus_mvp.public_event_listings ADD COLUMN IF NOT EXISTS event_options jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE nexus_mvp.public_event_listings ALTER COLUMN source_url DROP NOT NULL;

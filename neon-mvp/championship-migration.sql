CREATE TABLE IF NOT EXISTS nexus_mvp.city_championships (
 organization_id uuid PRIMARY KEY,
 revision bigint NOT NULL CHECK (revision > 0),
 state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object'),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS nexus_mvp.city_championship_operations (
 organization_id uuid NOT NULL,
 operation_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 revision bigint NOT NULL CHECK (revision > 0),
 request_hash text NOT NULL,
 command jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (organization_id, operation_id),
 UNIQUE (organization_id, revision)
);
GRANT SELECT, INSERT, UPDATE ON nexus_mvp.city_championships TO nexus_pilot_app;
GRANT SELECT, INSERT ON nexus_mvp.city_championship_operations TO nexus_pilot_app;
REVOKE DELETE, TRUNCATE ON nexus_mvp.city_championships FROM nexus_pilot_app;
REVOKE UPDATE, DELETE, TRUNCATE ON nexus_mvp.city_championship_operations FROM nexus_pilot_app;

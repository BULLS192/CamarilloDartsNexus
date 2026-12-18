CREATE TABLE IF NOT EXISTS nexus_mvp.city_championship_public_operations (
 organization_id uuid NOT NULL,
 operation_id uuid NOT NULL,
 revision bigint NOT NULL CHECK (revision > 0),
 request_hash text NOT NULL,
 command jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (organization_id, operation_id),
 UNIQUE (organization_id, revision)
);
GRANT SELECT, INSERT ON nexus_mvp.city_championship_public_operations TO nexus_pilot_app;
REVOKE UPDATE, DELETE, TRUNCATE ON nexus_mvp.city_championship_public_operations FROM nexus_pilot_app;

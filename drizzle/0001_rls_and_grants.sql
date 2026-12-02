-- Tenant isolation via PostgreSQL row-level security.
--
-- Every table with a tenant_id column is protected by a `tenant_isolation`
-- policy bound to the transaction-local setting `app.tenant_id`, which the
-- application sets in withTenant() (src/db/client.ts) from a VERIFIED
-- membership. If the setting is absent, no rows are visible or writable.
--
-- Exclusions (read during membership resolution, before a tenant context
-- exists; access is always filtered by authenticated user id in code):
--   tenant_memberships, invitations
--
-- Future migrations that add tenant tables MUST call:
--   SELECT cl_apply_tenant_rls();
-- An integration test (tests/integration/rls.test.ts) fails if any tenant
-- table is missing RLS.

CREATE OR REPLACE FUNCTION cl_apply_tenant_rls() RETURNS void
LANGUAGE plpgsql AS $fn$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public'
      AND c.column_name = 'tenant_id'
      AND t.table_type = 'BASE TABLE'
      AND c.table_name NOT IN ('tenant_memberships', 'invitations')
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', r.table_name);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', r.table_name);
    EXECUTE format(
      $p$CREATE POLICY tenant_isolation ON %I
           USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
           WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)$p$,
      r.table_name
    );
  END LOOP;
END;
$fn$;
--> statement-breakpoint
SELECT cl_apply_tenant_rls();
--> statement-breakpoint
-- Least-privilege grants for the runtime role (created by the operator; see docs/DEPLOYMENT.md).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'customerloop_app') THEN
    GRANT USAGE ON SCHEMA public TO customerloop_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO customerloop_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO customerloop_app;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO customerloop_app;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
      GRANT USAGE, SELECT ON SEQUENCES TO customerloop_app;

    -- Platform-managed tables are read-only for the runtime role. Writes go
    -- through the owner connection used by the Super Admin area only.
    REVOKE INSERT, UPDATE, DELETE ON platform_admins, system_settings,
      subscription_plans, ai_model_configurations FROM customerloop_app;

    -- Persistent job queue (pg-boss) lives in its own schema owned by the runtime role.
    EXECUTE 'CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION customerloop_app';
  END IF;
END
$$;

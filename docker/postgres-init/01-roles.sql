-- Local development only. Production roles are created by the operator
-- (see docs/DEPLOYMENT.md).
--
-- customerloop      : owner role. Runs migrations; owns tables (bypasses RLS
--                     because RLS is not FORCEd for owners). Used only by
--                     migrations and the platform-admin connection.
-- customerloop_app  : runtime role used by the web app and worker for all
--                     tenant-scoped work. Subject to row-level security.
CREATE ROLE customerloop_app LOGIN PASSWORD 'customerloop_app_dev_password' NOSUPERUSER NOBYPASSRLS;
GRANT CONNECT ON DATABASE customerloop TO customerloop_app;

CREATE DATABASE customerloop_test OWNER customerloop;
GRANT CONNECT ON DATABASE customerloop_test TO customerloop_app;

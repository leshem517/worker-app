-- The server (secret key = service_role) may READ the app's tables. It is
-- needed for the staff screen (reports, blocking) and for checking problems.
-- Writing stays limited to what was allowed before.
grant select on all tables in schema public to service_role;

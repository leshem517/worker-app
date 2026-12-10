-- The server (secret key = service_role) saves translations and the text of
-- voice messages. This project doesn't give new tables to service_role
-- automatically, so allow exactly what the server needs.

grant usage on schema public to service_role;

grant select, insert, update on public.translations to service_role;
grant select on public.messages to service_role;
grant update (body, source_lang) on public.messages to service_role;

-- Task 6: translation.
-- The message's language (source_lang) is now detected and saved by the
-- server, never by the sender, so a wrong value can't stop translations.
-- Translations are written only by the server (secret key); users can only read them.

revoke insert on public.messages from authenticated;
grant insert (conversation_id, kind, body, media_url) on public.messages to authenticated;

-- Values written by the app before this change were guesses; let the server detect them.
update public.messages set source_lang = null where source_lang is not null;

-- Make sure users can't write translations themselves.
revoke insert, update, delete on public.translations from authenticated, anon;

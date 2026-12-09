-- Permission (RLS) check. Safe to run any time in Supabase > SQL Editor:
-- it creates four fake users, tries things as each of them, then undoes
-- everything, so nothing is left behind. Every row should say PASS.

create or replace function pg_temp.rls_tests()
returns table (n int, result text, test text)
language plpgsql as $fn$
declare
  a uuid := gen_random_uuid();   -- group owner
  b uuid := gen_random_uuid();   -- joins by invite
  c uuid := gen_random_uuid();   -- outsider
  s uuid := gen_random_uuid();   -- staff member
  g uuid; comm uuid; d uuid; d2 uuid; msg uuid; inv text; link text;
  cnt int; ok boolean;
  r text[] := '{}';
begin
  begin
    -- setup (as the database owner)
    insert into auth.users (id, email) values
      (a, a || '@rls-test.invalid'), (b, b || '@rls-test.invalid'),
      (c, c || '@rls-test.invalid'), (s, s || '@rls-test.invalid');
    insert into public.profiles (id, display_name) values (a, 'A'), (b, 'B'), (c, 'C'), (s, 'S');
    insert into public.staff (user_id) values (s);

    set local role authenticated;

    -- ---------- A: creates a closed group, an open community, a message and an invite
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    g := public.create_conversation('group', 'Test group');
    comm := public.create_conversation('community', 'Test community', null, 'holon', 'IN');
    insert into public.messages (conversation_id, body) values (g, 'hello') returning id into msg;
    insert into public.invites (conversation_id) values (g) returning code into inv;
    r := r || array['PASS|יוצר הקבוצה יכול ליצור קבוצה, קהילה, הודעה והזמנה'];

    -- ---------- C: an outsider
    perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
    select count(*) into cnt from public.conversations where id = g;
    r := r || ((case when cnt = 0 then 'PASS' else 'FAIL' end) || '|זר לא רואה קבוצה סגורה');
    select count(*) into cnt from public.conversations where id = comm;
    r := r || ((case when cnt = 1 then 'PASS' else 'FAIL' end) || '|כל אחד מוצא קהילה פתוחה בחיפוש');
    select count(*) into cnt from public.messages where conversation_id = g;
    r := r || ((case when cnt = 0 then 'PASS' else 'FAIL' end) || '|זר לא קורא הודעות של קבוצה');
    select count(*) into cnt from public.profiles where id = a;
    r := r || ((case when cnt = 0 then 'PASS' else 'FAIL' end) || '|זר לא רואה פרופיל של מי שאין לו איתו שיחה');
    begin insert into public.messages (conversation_id, body) values (g, 'x'); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|זר לא יכול לשלוח הודעה לקבוצה');
    begin perform public.join_public(g); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|אי אפשר להצטרף לקבוצה סגורה בלי הזמנה');
    begin insert into public.members (conversation_id, user_id) values (g, c); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|אי אפשר להוסיף את עצמך לקבוצה בעקיפין');
    select count(*) into cnt from public.invites where conversation_id = g;
    r := r || ((case when cnt = 0 then 'PASS' else 'FAIL' end) || '|זר לא רואה קודי הזמנה');
    begin perform public.get_or_create_direct(a); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|זר לא יכול לפתוח צ׳אט אישי עם מי שהוא לא מכיר');
    begin perform 1 from public.contact_links limit 1; ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|אי אפשר לקרוא קישורים אישיים של אחרים');

    -- ---------- personal links: A shares a link, C opens it
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    link := public.my_contact_code();
    perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
    begin perform public.start_direct_with_link('no-such-code'); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|קישור אישי לא קיים לא עובד');
    d2 := public.start_direct_with_link(link);
    select count(*) into cnt from public.my_conversations() where id = d2 and other_user = a;
    r := r || ((case when cnt = 1 then 'PASS' else 'FAIL' end) || '|קישור אישי פותח צ׳אט, והוא מופיע ברשימת השיחות');
    select count(*) into cnt from public.profiles where id = a;
    r := r || ((case when cnt = 1 then 'PASS' else 'FAIL' end) || '|אחרי שנפתח צ׳אט רואים את הפרופיל של הצד השני');
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    begin perform public.start_direct_with_link(link); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|אי אפשר לפתוח צ׳אט עם עצמך');
    insert into public.messages (conversation_id, body) values (d2, 'hi C');
    perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
    select count(*) into cnt from public.my_conversations() where id = d2 and unread and last_body = 'hi C';
    r := r || ((case when cnt = 1 then 'PASS' else 'FAIL' end) || '|הודעה חדשה מסומנת "לא נקראה" ברשימה');
    begin perform public.ensure_direct(c, b); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|הפונקציה הפנימית חסומה למשתמשים');

    -- ---------- B: joins with the invite
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    perform public.join_by_invite(inv);
    select count(*) into cnt from public.messages where conversation_id = g;
    r := r || ((case when cnt = 1 then 'PASS' else 'FAIL' end) || '|מי שהצטרף בהזמנה קורא את ההודעות');
    select count(*) into cnt from public.profiles where id = a;
    r := r || ((case when cnt = 1 then 'PASS' else 'FAIL' end) || '|חברי קבוצה רואים את הפרופילים זה של זה');
    begin perform 1 from auth.users limit 1; ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|אף משתמש לא יכול לקרוא מספרי טלפון');
    begin update public.members set role = 'admin' where conversation_id = g and user_id = b; ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|חבר רגיל לא יכול להפוך את עצמו למנהל');
    update public.conversations set name = 'hacked' where id = g;
    get diagnostics cnt = row_count;
    r := r || ((case when cnt = 0 then 'PASS' else 'FAIL' end) || '|חבר רגיל לא יכול לשנות הגדרות קבוצה');
    begin perform public.set_member_role(g, b, 'admin'); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|חבר רגיל לא יכול למנות מנהלים');
    insert into public.blocks (blocked_user_id) values (a);
    select count(*) into cnt from public.messages where conversation_id = g;
    r := r || ((case when cnt = 0 then 'PASS' else 'FAIL' end) || '|הודעות של משתמש חסום מוסתרות ממי שחסם');
    begin perform public.get_or_create_direct(a); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|אי אפשר לפתוח צ׳אט אישי עם מי שחסמת');
    delete from public.blocks where blocked_user_id = a;
    d := public.get_or_create_direct(a);
    r := r || ((case when d is not null then 'PASS' else 'FAIL' end) || '|חברי קבוצה יכולים לפתוח צ׳אט אישי');
    insert into public.reports (target_type, target_id, reason) values ('message', msg, 'spam');
    r := r || array['PASS|משתמש יכול לדווח על הודעה'];

    -- ---------- A: admin powers
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    update public.conversations set admins_only_post = true, pinned_message_id = msg where id = g;
    get diagnostics cnt = row_count;
    r := r || ((case when cnt = 1 then 'PASS' else 'FAIL' end) || '|מנהל משנה הגדרות: "רק מנהלים מפרסמים" ונעיצת הודעה');
    perform public.set_member_role(g, b, 'admin');
    select count(*) into cnt from public.members where conversation_id = g and user_id = b and role = 'admin';
    r := r || ((case when cnt = 1 then 'PASS' else 'FAIL' end) || '|מנהל ממנה מנהל נוסף');
    perform public.set_member_role(g, b, 'member');
    select count(*) into cnt from public.reports;
    r := r || ((case when cnt = 0 then 'PASS' else 'FAIL' end) || '|משתמש לא רואה דיווחים של אחרים');

    -- ---------- B: now a regular member in an admins-only group
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    begin insert into public.messages (conversation_id, body) values (g, 'x'); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|במצב "רק מנהלים מפרסמים" חבר רגיל לא שולח');

    -- ---------- S: staff
    perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
    select count(*) into cnt from public.reports where target_id = msg;
    r := r || ((case when cnt = 1 then 'PASS' else 'FAIL' end) || '|צוות הניהול רואה את הדיווחים');
    insert into public.bans (user_id, reason) values (b, 'test');
    update public.messages set deleted_at = now() where id = msg;
    get diagnostics cnt = row_count;
    r := r || ((case when cnt = 1 then 'PASS' else 'FAIL' end) || '|צוות הניהול יכול להסיר תוכן');

    -- ---------- B: banned
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    begin insert into public.messages (conversation_id, body) values (d, 'hi'); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|משתמש חסום ע״י הצוות לא יכול לשלוח');
    begin insert into public.bans (user_id) values (c); ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|משתמש רגיל לא יכול לחסום אחרים מהאפליקציה');

    -- ---------- not signed in
    reset role;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    set local role anon;
    begin perform 1 from public.messages limit 1; ok := false;
    exception when others then ok := true; end;
    r := r || ((case when ok then 'PASS' else 'FAIL' end) || '|מי שלא מחובר לא רואה כלום');

    raise exception 'rls-tests-done';
  exception when others then
    if sqlerrm <> 'rls-tests-done' then
      r := r || ('FAIL|תקלה לא צפויה: ' || sqlerrm);
    end if;
  end;

  reset role;
  return query
    select t.i::int, split_part(t.v, '|', 1), split_part(t.v, '|', 2)
    from unnest(r) with ordinality as t(v, i)
    union all
    select 999,
      (select count(*) from unnest(r) x where x like 'PASS|%') || ' / ' || cardinality(r),
      'סיכום: עברו מתוך הכול'
    order by 1;
end;
$fn$;

select result, test from pg_temp.rls_tests();

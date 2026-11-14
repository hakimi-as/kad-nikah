-- Give an account access to /admin.
-- First create the account: Dashboard → Authentication → Users → Add user → Create new user
-- (tick "Auto Confirm User"). Then change the email below and run this in the SQL Editor.

insert into public.organizers (user_id)
select id from auth.users where email = 'CHANGE-ME@example.com'
on conflict do nothing;

-- Check who has access:
select u.email from public.organizers o join auth.users u on u.id = o.user_id;

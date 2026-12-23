-- Marketing Hub — Aba Acessos
-- Perfil com e-mail, cargo e status; admin pode ver e editar perfis.

alter table public.profiles
  add column if not exists email text,
  add column if not exists job_title text,
  add column if not exists active boolean not null default true,
  add column if not exists invited_at timestamptz,
  add column if not exists last_sign_in_at timestamptz;

update public.profiles p set email = u.email, last_sign_in_at = u.last_sign_in_at
  from auth.users u where u.id = p.id;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, job_title, invited_at)
  values (new.id, new.raw_user_meta_data->>'full_name', new.email,
          new.raw_user_meta_data->>'job_title', new.invited_at)
  on conflict (id) do nothing;
  if not exists (select 1 from public.user_roles) then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end $$;

-- Mantém e-mail e último acesso sincronizados
create or replace function public.sync_user_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email, last_sign_in_at = new.last_sign_in_at where id = new.id;
  return new;
end $$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated after update of email, last_sign_in_at on auth.users
  for each row execute function public.sync_user_profile();

drop policy if exists "admin edita perfis" on public.profiles;
create policy "admin edita perfis" on public.profiles for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

grant select, update on public.profiles to authenticated;

-- Documentos Hub — Fundação
-- Pode rodar no MESMO projeto Supabase do Marketing Hub (logins e papéis compartilhados)
-- ou em um projeto novo: tudo o que é compartilhado é criado só se ainda não existir.

create extension if not exists pgcrypto;

-- ===== Base compartilhada (papéis, perfis, auditoria) =====
do $$ begin
  create type public.app_role as enum ('admin', 'editor', 'viewer');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_member(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id)
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- O primeiro usuário cadastrado vira admin; os demais entram sem papel até um admin liberar.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name) values (new.id, new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;
  if not exists (select 1 from public.user_roles) then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end $$;

do $$ begin
  create trigger on_auth_user_created after insert on auth.users
    for each row execute function public.handle_new_user();
exception when duplicate_object then null; end $$;

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "perfil próprio ou admin" on public.profiles;
create policy "perfil próprio ou admin" on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_role(auth.uid(), 'admin'));
drop policy if exists "editar perfil próprio" on public.profiles;
create policy "editar perfil próprio" on public.profiles for update to authenticated
  using (id = auth.uid());
drop policy if exists "ver papéis próprios ou admin" on public.user_roles;
create policy "ver papéis próprios ou admin" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
drop policy if exists "admin gerencia papéis" on public.user_roles;
create policy "admin gerencia papéis" on public.user_roles for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
drop policy if exists "admin lê auditoria" on public.audit_logs;
create policy "admin lê auditoria" on public.audit_logs for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- ===== Documentos: alunos no fluxo de emissão =====
-- Etapas: pendente → conferido → emitido → enviado
create table if not exists public.doc_students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cpf text,
  course text,
  matricula text,
  model text not null default 'diploma-ead-unicorp',
  status text not null default 'pendente' check (status in ('pendente','conferido','emitido','enviado')),
  data jsonb not null default '{}'::jsonb,   -- todas as colunas da planilha unificada
  source text not null default 'csv' check (source in ('csv','sgu','manual')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Um aluno não entra duas vezes no mesmo curso (por CPF); sem CPF, não há trava.
create unique index if not exists doc_students_cpf_course_uk
  on public.doc_students (cpf, course) where cpf is not null and cpf <> '';
create index if not exists doc_students_status_idx on public.doc_students (status);

create table if not exists public.doc_events (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.doc_students(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null,                 -- importado, status, edicao, emissao
  from_status text,
  to_status text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists doc_events_student_idx on public.doc_events (student_id, created_at desc);

create table if not exists public.doc_emissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.doc_students(id) on delete cascade,
  model text not null,
  file_name text not null,
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  snapshot jsonb not null default '{}'::jsonb   -- dados usados no momento da emissão
);
create index if not exists doc_emissions_student_idx on public.doc_emissions (student_id, issued_at desc);

drop trigger if exists doc_students_touch on public.doc_students;
create trigger doc_students_touch before update on public.doc_students
  for each row execute function public.touch_updated_at();

-- Histórico automático: toda mudança de etapa e toda importação ficam registradas.
create or replace function public.doc_students_log()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.doc_events (student_id, user_id, kind, to_status, note)
    values (new.id, auth.uid(), 'importado', new.status, new.source);
  elsif new.status is distinct from old.status then
    insert into public.doc_events (student_id, user_id, kind, from_status, to_status)
    values (new.id, auth.uid(), 'status', old.status, new.status);
  elsif new.data is distinct from old.data then
    insert into public.doc_events (student_id, user_id, kind, note)
    values (new.id, auth.uid(), 'edicao', 'Dados do aluno alterados');
  end if;
  return new;
end $$;

drop trigger if exists doc_students_log_trg on public.doc_students;
create trigger doc_students_log_trg after insert or update on public.doc_students
  for each row execute function public.doc_students_log();

-- ===== Permissões (RLS): membros leem; admin e editor escrevem =====
alter table public.doc_students enable row level security;
alter table public.doc_events enable row level security;
alter table public.doc_emissions enable row level security;

do $$
declare t text;
begin
  foreach t in array array['doc_students','doc_events','doc_emissions']
  loop
    execute format('drop policy if exists "membros leem" on public.%I', t);
    execute format('create policy "membros leem" on public.%I for select to authenticated using (public.is_member(auth.uid()))', t);
    execute format('drop policy if exists "admin e editor escrevem" on public.%I', t);
    execute format('create policy "admin e editor escrevem" on public.%I for all to authenticated using (public.has_role(auth.uid(), ''admin'') or public.has_role(auth.uid(), ''editor'')) with check (public.has_role(auth.uid(), ''admin'') or public.has_role(auth.uid(), ''editor''))', t);
  end loop;
end $$;

grant select, insert, update, delete on public.doc_students, public.doc_events, public.doc_emissions to authenticated;
grant usage, select on all sequences in schema public to authenticated;

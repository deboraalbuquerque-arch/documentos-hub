-- Projetos novos do Supabase não liberam tabelas para o service_role automaticamente.
-- Sem isso, a função manage-users não consegue ler os papéis e recusa todo mundo.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

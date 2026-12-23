-- Um mesmo aluno pode ter documentos de modelos diferentes (diploma, histórico, declaração…).
-- A trava de duplicidade passa a considerar o modelo.
drop index if exists public.doc_students_cpf_course_uk;
create unique index if not exists doc_students_cpf_course_model_uk
  on public.doc_students (cpf, course, model) where cpf is not null and cpf <> '';
alter table public.doc_students alter column model set default 'diploma-ead-unicorp';

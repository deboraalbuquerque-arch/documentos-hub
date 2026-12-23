# Documentos Hub — Grupo UNICORP

Painel central para emissão de diplomas e documentos acadêmicos (React + Vite + Tailwind + Supabase, hospedagem na Vercel).

## O que já funciona
- **Painel com fluxo**: Pendente → Conferido → Emitido → Enviado, com busca, filtros por curso e por modelo, seleção em lote e histórico de cada aluno.
- **11 modelos de documento**: diploma EaD Unicorp, diplomas CIEP (EaD e por competência), certificado e atestado de especialização, declaração acadêmica, demonstrativo de frequência, relatórios, ata da banca e histórico Forma Mais. O modelo é escolhido na importação, trocado por aluno ou em lote no painel.
- **Importar alunos** por CSV (`;` ou `,`, UTF-8 ou Windows-1252). Modo "Automático" cria um documento para cada modelo que combina com a linha.
- **Conferência**: edite os campos do modelo, as disciplinas e as observações de cada aluno.
- **Emissão** no navegador: um aluno gera `.docx`; vários geram `.zip`. Cada emissão fica registrada.
- **Acessos** (admin): convites e papéis admin/editor/leitura.

## Como colocar no ar
1. **Supabase**: no SQL Editor rode `supabase/migrations/0001` a `0004`, em ordem. Opcional: função `manage-users` (`supabase/functions/manage-users/index.ts`, Verify JWT desligado) para convidar pessoas.
2. **Vercel**: importe o repositório e defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. No Supabase, em Authentication → URL Configuration, informe o endereço do site.

## Adicionar um modelo
Crie `public/modelos/<id>/modelo.docx` (campos `{{CAMPO}}` ou MERGEFIELD) e `config.json`, e inclua o modelo em `public/modelos/index.json`.

## Próximas etapas
Leitura direta do SGU, envio ao Drive e e-mail, cadastro dos 27 cursos técnicos da Unicorp.

## Emissão em PDF

Os documentos são preenchidos no navegador (.docx) e convertidos para PDF por `api/pdf.ts`, que usa um servidor
[Gotenberg](https://gotenberg.dev) (LibreOffice) — o PDF sai idêntico ao Word. Variáveis na Vercel:

- `GOTENBERG_URL` — endereço do Gotenberg (ex.: `https://meu-gotenberg.onrender.com`)
- `GOTENBERG_USER` / `GOTENBERG_PASSWORD` — opcionais, se o Gotenberg tiver login básico

A função só aceita usuários logados (valida o token do Supabase).

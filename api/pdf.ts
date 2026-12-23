// Converte um .docx em PDF usando um servidor Gotenberg (LibreOffice). Só usuários logados no Documentos Hub.
// Variáveis de ambiente na Vercel: GOTENBERG_URL (obrigatória), GOTENBERG_USER e GOTENBERG_PASSWORD (opcionais).
type Req = { method?: string; headers: Record<string, string | string[] | undefined>; body?: unknown }
type Res = { status(c: number): Res; setHeader(k: string, v: string): void; send(b: unknown): void; json(b: unknown): void }

export const config = { maxDuration: 60 }

const msg = (res: Res, code: number, error: string) => res.status(code).json({ error })

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') return msg(res, 405, 'Use POST.')

  const gotenberg = process.env.GOTENBERG_URL?.replace(/\/+$/, '')
  if (!gotenberg) return msg(res, 503, 'Conversor de PDF não configurado (falta GOTENBERG_URL na Vercel).')

  const supaUrl = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL
  const anon = process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY
  const auth = String(req.headers.authorization ?? '')
  if (!supaUrl || !anon || !auth.startsWith('Bearer ')) return msg(res, 401, 'Faça login para gerar PDF.')
  const who = await fetch(`${supaUrl}/auth/v1/user`, { headers: { apikey: anon, Authorization: auth } })
  if (!who.ok) return msg(res, 401, 'Sessão inválida. Entre de novo.')

  const body = req.body
  const bytes = Buffer.isBuffer(body) ? body : typeof body === 'string' ? Buffer.from(body, 'binary') : null
  if (!bytes || bytes.length < 100) return msg(res, 400, 'Arquivo .docx ausente.')

  const headers: Record<string, string> = {}
  if (process.env.GOTENBERG_USER) {
    headers.Authorization = 'Basic ' + Buffer.from(`${process.env.GOTENBERG_USER}:${process.env.GOTENBERG_PASSWORD ?? ''}`).toString('base64')
  }
  // O plano gratuito da Render "dorme": enquanto acorda ele responde 502/503/504, então tentamos de novo.
  let r: Response | null = null
  for (let i = 0; i < 6; i++) {
    try {
      const f = new FormData()
      f.append('files', new Blob([new Uint8Array(bytes)]), 'documento.docx')
      r = await fetch(`${gotenberg}/forms/libreoffice/convert`, { method: 'POST', body: f, headers, signal: AbortSignal.timeout(45_000) })
    } catch {
      r = null
    }
    if (r && ![502, 503, 504].includes(r.status)) break
    if (i < 5) await new Promise((ok) => setTimeout(ok, 6_000))
  }
  if (!r) return msg(res, 502, 'Não consegui falar com o conversor de PDF.')
  if (!r.ok) return msg(res, 502, `O conversor de PDF respondeu ${r.status}. Se continuar, veja os logs do serviço na Render (pode ser falta de memória).`)
  res.setHeader('Content-Type', 'application/pdf')
  res.status(200).send(Buffer.from(await r.arrayBuffer()))
}

import { supabase } from './supabase'

/** Converte o .docx gerado em PDF (LibreOffice no servidor, fiel ao Word). */
export async function docxToPdf(docx: Blob): Promise<Blob> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Sessão expirada. Entre de novo para gerar PDF.')
  let r: Response
  try {
    r = await fetch('/api/pdf', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
      body: docx,
    })
  } catch {
    throw new Error('Não consegui gerar o PDF (sem conexão com o servidor).')
  }
  if (!r.ok) {
    const e = await r.json().catch(() => null)
    throw new Error(e?.error ?? `Falha ao gerar o PDF (${r.status}).`)
  }
  return r.blob()
}

export const toPdfName = (fileName: string) => fileName.replace(/\.docx$/i, '.pdf')

import { supabase } from './supabase'
import { appliesTo, loadModels } from './engine'
import type { DocStatus, Emission, Student, StudentData, StudentEvent } from './types'

const PAGE = 1000

export async function fetchStudents(): Promise<Student[]> {
  const out: Student[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('doc_students').select('*')
      .order('updated_at', { ascending: false }).range(from, from + PAGE - 1)
    if (error) throw error
    out.push(...((data ?? []) as Student[]))
    if (!data || data.length < PAGE) break
  }
  return out
}

export async function fetchEvents(studentId: string): Promise<StudentEvent[]> {
  const { data, error } = await supabase.from('doc_events').select('*')
    .eq('student_id', studentId).order('created_at', { ascending: false }).limit(100)
  if (error) throw error
  return (data ?? []) as StudentEvent[]
}

export async function fetchEmissions(): Promise<Emission[]> {
  const { data, error } = await supabase.from('doc_emissions')
    .select('id, student_id, model, file_name, issued_at, student:doc_students(name, course)')
    .order('issued_at', { ascending: false }).limit(500)
  if (error) throw error
  return (data ?? []) as unknown as Emission[]
}

export async function setStatus(ids: string[], status: DocStatus) {
  const { error } = await supabase.from('doc_students').update({ status }).in('id', ids)
  if (error) throw error
}

export async function saveData(id: string, patch: StudentData, current: Student) {
  const data = { ...current.data, ...patch }
  const { error } = await supabase.from('doc_students').update({
    data,
    name: data.NOME || current.name,
    cpf: data.CPF || null,
    course: data.CURSO || null,
    matricula: data.MATRICULA || null,
  }).eq('id', id)
  if (error) throw error
}

export async function saveNotes(id: string, notes: string) {
  const { error } = await supabase.from('doc_students').update({ notes: notes || null }).eq('id', id)
  if (error) throw error
}

export async function setModel(ids: string[], model: string) {
  const { error } = await supabase.from('doc_students').update({ model }).in('id', ids)
  if (error) throw error
}

export async function recordEmission(student: Student, fileName: string) {
  const { data: u } = await supabase.auth.getUser()
  const { error } = await supabase.from('doc_emissions').insert({
    student_id: student.id, model: student.model, file_name: fileName, issued_by: u.user?.id ?? null, snapshot: student.data,
  })
  if (error) throw error
}

export async function deleteStudents(ids: string[]) {
  const { error } = await supabase.from('doc_students').delete().in('id', ids)
  if (error) throw error
}

const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().toUpperCase()
const digits = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '')

export const keyOf = (s: { name: string | null; cpf: string | null; course: string | null; matricula: string | null; model: string }) =>
  (digits(s.cpf) ? `cpf:${digits(s.cpf)}|${norm(s.course)}` : `nome:${norm(s.name)}|${norm(s.course)}|${norm(s.matricula)}`) + `|${s.model}`

export interface ImportResult { created: number; updated: number; skipped: number }

const pick = (row: Record<string, string>, ...names: string[]) => {
  for (const n of names) {
    const k = Object.keys(row).find((x) => x.trim().toLowerCase() === n.toLowerCase())
    if (k && row[k]?.trim()) return row[k].trim()
  }
  return ''
}

/** model = id do modelo, ou "auto" para criar um documento por modelo que se aplica a cada linha. */
export async function importRows(rows: Record<string, string>[], model: string): Promise<ImportResult> {
  const { data: u } = await supabase.auth.getUser()
  const models = await loadModels()
  const existing = await fetchStudents()
  const byKey = new Map(existing.map((s) => [keyOf(s), s]))
  const res: ImportResult = { created: 0, updated: 0, skipped: 0 }
  const inserts: Record<string, unknown>[] = []
  const seen = new Set<string>()

  for (const row of rows) {
    const clean = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== ''))
    const nome = pick(row, 'NOME', 'Nome_do_Aluno', 'Nome')
    if (!nome) { res.skipped++; continue }
    if (!clean.NOME) clean.NOME = nome
    const targets = model === 'auto' ? models.filter((m) => appliesTo(m, clean)).map((m) => m.id) : [model]
    if (targets.length === 0) { res.skipped++; continue }
    for (const mid of targets) {
      const rec = { name: nome, cpf: pick(row, 'CPF') || null, course: pick(row, 'CURSO') || null, matricula: pick(row, 'MATRICULA') || null, model: mid }
      const k = keyOf(rec)
      if (seen.has(k)) { res.skipped++; continue }
      seen.add(k)
      const found = byKey.get(k)
      if (found) {
        const { error } = await supabase.from('doc_students').update({ data: { ...found.data, ...clean }, matricula: rec.matricula ?? found.matricula }).eq('id', found.id)
        if (error) throw error
        res.updated++
      } else {
        inserts.push({ ...rec, data: clean, source: 'csv', created_by: u.user?.id ?? null })
      }
    }
  }
  for (let i = 0; i < inserts.length; i += 200) {
    const chunk = inserts.slice(i, i + 200)
    const { error } = await supabase.from('doc_students').insert(chunk)
    if (error) throw error
    res.created += chunk.length
  }
  return res
}

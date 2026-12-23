import { supabase } from './supabase'
import { MODEL_ID } from './diploma'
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

export async function recordEmission(student: Student, fileName: string) {
  const { data: u } = await supabase.auth.getUser()
  const { error } = await supabase.from('doc_emissions').insert({
    student_id: student.id, model: MODEL_ID, file_name: fileName, issued_by: u.user?.id ?? null, snapshot: student.data,
  })
  if (error) throw error
}

export async function deleteStudents(ids: string[]) {
  const { error } = await supabase.from('doc_students').delete().in('id', ids)
  if (error) throw error
}

const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().toUpperCase()
const digits = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '')

export const keyOf = (s: { name: string | null; cpf: string | null; course: string | null; matricula: string | null }) =>
  digits(s.cpf) ? `cpf:${digits(s.cpf)}|${norm(s.course)}` : `nome:${norm(s.name)}|${norm(s.course)}|${norm(s.matricula)}`

export interface ImportResult { created: number; updated: number; skipped: number }

export async function importRows(rows: Record<string, string>[]): Promise<ImportResult> {
  const { data: u } = await supabase.auth.getUser()
  const existing = await fetchStudents()
  const byKey = new Map(existing.map((s) => [keyOf(s), s]))
  const res: ImportResult = { created: 0, updated: 0, skipped: 0 }
  const inserts: Record<string, unknown>[] = []
  const seen = new Set<string>()

  for (const row of rows) {
    const nome = row.NOME?.trim()
    if (!nome) { res.skipped++; continue }
    const rec = { name: nome, cpf: row.CPF?.trim() || null, course: row.CURSO?.trim() || null, matricula: row.MATRICULA?.trim() || null }
    const k = keyOf(rec)
    if (seen.has(k)) { res.skipped++; continue }
    seen.add(k)
    const clean = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== ''))
    const found = byKey.get(k)
    if (found) {
      const { error } = await supabase.from('doc_students').update({ data: { ...found.data, ...clean }, matricula: rec.matricula ?? found.matricula }).eq('id', found.id)
      if (error) throw error
      res.updated++
    } else {
      inserts.push({ ...rec, data: clean, source: 'csv', created_by: u.user?.id ?? null })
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

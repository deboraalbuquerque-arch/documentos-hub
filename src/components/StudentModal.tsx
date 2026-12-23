import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { buildDiploma, CORE_FIELDS, downloadBlob, FIELD_LABEL, parseDisciplines, REGISTRO_FIELDS } from '../lib/diploma'
import { fetchEvents, recordEmission, saveData, saveNotes, setStatus } from '../lib/students'
import { fmtDate } from '../lib/format'
import { STATUSES, STATUS_LABEL, type DocStatus, type Student, type StudentData } from '../lib/types'
import { Button, ErrorNote, Field, Input, Modal, Select, Textarea } from './ui'

const SIMPLE = [...CORE_FIELDS.filter(([k]) => !['DISCIPLINAS', 'PERFIL'].includes(k)), ...REGISTRO_FIELDS, ['POLO', 'Polo'] as [string, string]]

export function StudentModal({ student, onClose }: { student: Student | null; onClose: () => void }) {
  const { canEdit } = useAuth()
  const qc = useQueryClient()
  const [form, setForm] = useState<StudentData>({})
  const [notes, setNotes] = useState('')
  const [status, setSt] = useState<DocStatus>('pendente')

  useEffect(() => {
    if (student) { setForm(student.data); setNotes(student.notes ?? ''); setSt(student.status) }
  }, [student])

  const { data: events = [] } = useQuery({
    queryKey: ['events', student?.id], queryFn: () => fetchEvents(student!.id), enabled: Boolean(student),
  })

  const save = useMutation({
    mutationFn: async () => {
      if (!student) return
      await saveData(student.id, form, student)
      if (notes !== (student.notes ?? '')) await saveNotes(student.id, notes)
      if (status !== student.status) await setStatus([student.id], status)
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['students'] }); qc.invalidateQueries({ queryKey: ['events'] }); onClose() },
  })

  const emit = useMutation({
    mutationFn: async () => {
      if (!student) return
      const merged = { ...student, data: form }
      const f = await buildDiploma(form)
      await recordEmission(merged, f.fileName)
      downloadBlob(f.blob, f.fileName)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['emissions'] }),
  })

  if (!student) return null
  const discs = parseDisciplines(form.DISCIPLINAS)
  const set = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }))

  return (
    <Modal open onClose={onClose} title={student.name}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {SIMPLE.map(([k]) => (
            <Field key={k} label={FIELD_LABEL[k] ?? k}>
              <Input value={form[k] ?? ''} disabled={!canEdit} onChange={(e) => set(k, e.target.value)} />
            </Field>
          ))}
        </div>
        <Field label="Perfil profissional"><Textarea rows={3} value={form.PERFIL ?? ''} disabled={!canEdit} onChange={(e) => set('PERFIL', e.target.value)} /></Field>
        <Field label="Disciplinas" hint={`${discs.length} reconhecida(s). Formato: NOME (80 h) - 8,00 | OUTRA (40 h) - 9,00`}>
          <Textarea rows={4} value={form.DISCIPLINAS ?? ''} disabled={!canEdit} onChange={(e) => set('DISCIPLINAS', e.target.value)} />
        </Field>
        <Field label="Etapa">
          <Select value={status} disabled={!canEdit} onChange={(e) => setSt(e.target.value as DocStatus)}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </Select>
        </Field>
        <Field label="Observações"><Textarea rows={2} value={notes} disabled={!canEdit} onChange={(e) => setNotes(e.target.value)} /></Field>

        <div>
          <h3 className="mb-1 text-sm font-medium">Histórico</h3>
          <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-slate-500">
            {events.map((e) => (
              <li key={e.id}>{fmtDate(e.created_at)} — {e.kind === 'status' ? `${e.from_status} → ${e.to_status}` : e.kind}{e.note ? ` (${e.note})` : ''}</li>
            ))}
            {events.length === 0 && <li>Sem registros.</li>}
          </ul>
        </div>

        <ErrorNote error={save.error ?? emit.error} />
        <div className="flex justify-between gap-2">
          <Button variant="secondary" disabled={emit.isPending} onClick={() => emit.mutate()}><Download size={16} /> Baixar diploma</Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Fechar</Button>
            {canEdit && <Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Salvando…' : 'Salvar'}</Button>}
          </div>
        </div>
      </div>
    </Modal>
  )
}

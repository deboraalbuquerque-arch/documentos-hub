import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { downloadBlob, fieldLabel, isLongField } from '../lib/diploma'
import { buildDocument, editableFields } from '../lib/engine'
import { docxToPdf, toPdfName } from '../lib/pdf'
import { fetchEvents, recordEmission, saveData, saveNotes, setModel, setStatus } from '../lib/students'
import { useModels } from '../lib/useModels'
import { fmtDate } from '../lib/format'
import { STATUSES, STATUS_LABEL, type DocStatus, type Student, type StudentData } from '../lib/types'
import { Button, ErrorNote, Field, Input, Modal, Select, Textarea } from './ui'

export function StudentModal({ student, onClose }: { student: Student | null; onClose: () => void }) {
  const { canEdit } = useAuth()
  const qc = useQueryClient()
  const { models, byId } = useModels()
  const [form, setForm] = useState<StudentData>({})
  const [notes, setNotes] = useState('')
  const [status, setSt] = useState<DocStatus>('pendente')
  const [model, setMdl] = useState('')

  useEffect(() => {
    if (student) { setForm(student.data); setNotes(student.notes ?? ''); setSt(student.status); setMdl(student.model) }
  }, [student])

  const { data: events = [] } = useQuery({
    queryKey: ['events', student?.id], queryFn: () => fetchEvents(student!.id), enabled: Boolean(student),
  })

  const save = useMutation({
    mutationFn: async () => {
      if (!student) return
      await saveData(student.id, form, student)
      if (notes !== (student.notes ?? '')) await saveNotes(student.id, notes)
      if (model !== student.model) await setModel([student.id], model)
      if (status !== student.status) await setStatus([student.id], status)
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['students'] }); qc.invalidateQueries({ queryKey: ['events'] }); onClose() },
  })

  const cfg = byId.get(model)
  const emit = useMutation({
    mutationFn: async () => {
      if (!student || !cfg) return
      const d = await buildDocument(cfg, form)
      const f = { blob: await docxToPdf(d.blob), fileName: toPdfName(d.fileName) }
      await recordEmission({ ...student, data: form, model }, f.fileName)
      downloadBlob(f.blob, f.fileName)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['emissions'] }),
  })

  if (!student) return null
  const fields = cfg ? editableFields(cfg) : []
  const set = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }))
  const keyOf = (f: string) => Object.keys(form).find((k) => k.toLowerCase() === f.toLowerCase()) ?? f

  return (
    <Modal open onClose={onClose} title={student.name}>
      <div className="space-y-4">
        <Field label="Modelo de documento">
          <Select value={model} disabled={!canEdit} onChange={(e) => setMdl(e.target.value)}>
            {models.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </Select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.filter((f) => !isLongField(f)).map((f) => (
            <Field key={f} label={fieldLabel(f)}>
              <Input value={form[keyOf(f)] ?? ''} disabled={!canEdit} onChange={(e) => set(keyOf(f), e.target.value)} />
            </Field>
          ))}
        </div>
        {fields.filter(isLongField).map((f) => (
          <Field key={f} label={fieldLabel(f)} hint={['DISCIPLINAS', 'MODULOS', 'ATIVIDADES'].includes(f) ? 'Um item por linha, ou separados por " | ". Campos de cada item separados por "|".' : undefined}>
            <Textarea rows={f === 'PERFIL' || f === 'SINTESE' ? 3 : 4} value={form[keyOf(f)] ?? ''} disabled={!canEdit} onChange={(e) => set(keyOf(f), e.target.value)} />
          </Field>
        ))}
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
          <Button variant="secondary" disabled={emit.isPending || !cfg} onClick={() => emit.mutate()}><Download size={16} /> Baixar documento</Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Fechar</Button>
            {canEdit && <Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Salvando…' : 'Salvar'}</Button>}
          </div>
        </div>
      </div>
    </Modal>
  )
}

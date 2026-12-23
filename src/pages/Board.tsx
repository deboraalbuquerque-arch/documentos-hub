import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Download, Search, Trash2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { buildZip, downloadBlob } from '../lib/diploma'
import { buildDocument, missingFor } from '../lib/engine'
import { docxToPdf, toPdfName } from '../lib/pdf'
import { deleteStudents, fetchStudents, recordEmission, setModel, setStatus } from '../lib/students'
import { useModels } from '../lib/useModels'
import { STATUSES, STATUS_HINT, STATUS_LABEL, type DocStatus, type Student } from '../lib/types'
import { Badge, Button, Card, cn, Empty, ErrorNote, Input, PageHeader, Select } from '../components/ui'
import { StudentModal } from '../components/StudentModal'
import { Link } from 'react-router-dom'

const COLOR: Record<DocStatus, string> = {
  pendente: 'bg-amber-500', conferido: 'bg-sky-500', emitido: 'bg-indigo-500', enviado: 'bg-emerald-500',
}
const NEXT: Partial<Record<DocStatus, DocStatus>> = { pendente: 'conferido', conferido: 'emitido', emitido: 'enviado' }

export function Board() {
  const { canEdit } = useAuth()
  const qc = useQueryClient()
  const { data: students = [], isLoading, error } = useQuery({ queryKey: ['students'], queryFn: fetchStudents })
  const [q, setQ] = useState('')
  const [course, setCourse] = useState('')
  const [modelFilter, setModelFilter] = useState('')
  const { models, byId } = useModels()
  const [open, setOpen] = useState<Student | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [msg, setMsg] = useState<string | null>(null)

  const courses = useMemo(() => [...new Set(students.map((s) => s.course).filter(Boolean) as string[])].sort(), [students])
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase()
    return students.filter((s) =>
      (!course || s.course === course) && (!modelFilter || s.model === modelFilter) &&
      (!t || s.name.toLowerCase().includes(t) || (s.cpf ?? '').includes(t) || (s.matricula ?? '').includes(t)))
  }, [students, q, course, modelFilter])

  const refresh = () => qc.invalidateQueries({ queryKey: ['students'] })
  const move = useMutation({
    mutationFn: ({ ids, to }: { ids: string[]; to: DocStatus }) => setStatus(ids, to),
    onSuccess: () => { setSelected(new Set()); refresh() },
  })
  const changeModel = useMutation({
    mutationFn: ({ ids, model }: { ids: string[]; model: string }) => setModel(ids, model),
    onSuccess: () => { setSelected(new Set()); refresh() },
  })
  const remove = useMutation({
    mutationFn: (ids: string[]) => deleteStudents(ids),
    onSuccess: () => { setSelected(new Set()); refresh() },
  })

  const emit = useMutation({
    mutationFn: async (list: Student[]) => {
      const files: { fileName: string; blob: Blob }[] = []
      for (const s of list) {
        const cfg = byId.get(s.model)
        if (!cfg) throw new Error(`Modelo não encontrado para ${s.name}.`)
        const d = await buildDocument(cfg, s.data)
        const f = { blob: await docxToPdf(d.blob), fileName: toPdfName(d.fileName) }
        files.push(f)
        await recordEmission(s, f.fileName)
      }
      if (files.length === 1) downloadBlob(files[0].blob, files[0].fileName)
      else downloadBlob(await buildZip(files), `DOCUMENTOS - ${new Date().toISOString().slice(0, 10)}.zip`)
      await setStatus(list.map((s) => s.id), 'emitido')
      return files.length
    },
    onSuccess: (n) => { setMsg(`${n} documento(s) gerado(s) e movido(s) para "Emitido".`); setSelected(new Set()); refresh() },
  })

  const toggle = (id: string) => setSelected((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const selectedList = filtered.filter((s) => selected.has(s.id))
  const selStatuses = new Set(selectedList.map((s) => s.status))
  const canEmit = selectedList.length > 0 && selectedList.every((s) => s.status === 'conferido' || s.status === 'emitido')
  const nextOfSel = selStatuses.size === 1 ? NEXT[[...selStatuses][0]] : undefined

  return (
    <div>
      <PageHeader
        title="Painel de emissão"
        subtitle="Cada aluno passa por: pendente → conferido → emitido → enviado."
        actions={<Link to="/importar"><Button>Importar alunos</Button></Link>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {STATUSES.map((s) => (
          <Card key={s} className="!p-4">
            <div className="flex items-center gap-2 text-sm text-slate-500"><span className={cn('h-2 w-2 rounded-full', COLOR[s])} />{STATUS_LABEL[s]}</div>
            <div className="mt-1 text-2xl font-semibold">{students.filter((x) => x.status === s).length}</div>
          </Card>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-72 max-w-full">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <Input className="pl-9" placeholder="Buscar por nome, CPF ou matrícula" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="w-64" value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="">Todos os cursos</option>
          {courses.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select className="w-64" value={modelFilter} onChange={(e) => setModelFilter(e.target.value)}>
          <option value="">Todos os modelos</option>
          {models.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </Select>
        {canEdit && selectedList.length > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-500">{selectedList.length} selecionado(s)</span>
            <Select className="w-52" value="" onChange={(e) => { if (e.target.value) changeModel.mutate({ ids: selectedList.map((s) => s.id), model: e.target.value }) }}>
              <option value="">Trocar modelo…</option>
              {models.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </Select>
            {nextOfSel && nextOfSel !== 'emitido' && (
              <Button variant="secondary" disabled={move.isPending} onClick={() => move.mutate({ ids: selectedList.map((s) => s.id), to: nextOfSel })}>
                <ArrowRight size={16} /> Mover para {STATUS_LABEL[nextOfSel]}
              </Button>
            )}
            <Button disabled={!canEmit || emit.isPending} onClick={() => emit.mutate(selectedList)}>
              <Download size={16} /> {emit.isPending ? 'Gerando…' : 'Emitir documentos'}
            </Button>
            <Button variant="ghost" aria-label="Excluir" onClick={() => { if (confirm(`Excluir ${selectedList.length} aluno(s) do painel?`)) remove.mutate(selectedList.map((s) => s.id)) }}>
              <Trash2 size={16} />
            </Button>
          </div>
        )}
      </div>

      {msg && <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{msg}</p>}
      <ErrorNote error={error ?? move.error ?? emit.error ?? remove.error ?? changeModel.error} />

      {isLoading ? <p className="text-sm text-slate-500">Carregando…</p> : students.length === 0 ? (
        <Empty title="Nenhum aluno no painel ainda">Use <Link to="/importar" className="text-indigo-600 underline">Importar alunos</Link> para subir a planilha unificada.</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-4">
          {STATUSES.map((st) => {
            const col = filtered.filter((s) => s.status === st)
            return (
              <div key={st} className="min-w-0 rounded-xl bg-slate-100/70 p-3 dark:bg-slate-900/60">
                <div className="mb-1 flex items-center justify-between px-1">
                  <span className="flex items-center gap-2 text-sm font-semibold"><span className={cn('h-2 w-2 rounded-full', COLOR[st])} />{STATUS_LABEL[st]}</span>
                  <Badge>{col.length}</Badge>
                </div>
                <p className="mb-3 px-1 text-xs text-slate-500">{STATUS_HINT[st]}</p>
                <div className="space-y-2">
                  {col.map((s) => {
                    const cfg = byId.get(s.model)
                    const miss = cfg ? missingFor(cfg, s.data).length : 0
                    return (
                      <div key={s.id} className={cn('rounded-lg border bg-white p-3 text-sm shadow-sm dark:bg-slate-900', selected.has(s.id) ? 'border-indigo-500' : 'border-slate-200 dark:border-slate-800')}>
                        <div className="flex items-start gap-2">
                          {canEdit && <input type="checkbox" className="mt-1" checked={selected.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Selecionar ${s.name}`} />}
                          <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(s)}>
                            <div className="truncate font-medium">{s.name}</div>
                            <div className="truncate text-xs text-slate-500">{s.course ?? 'Sem curso'}</div>
                            <div className="mt-1 truncate text-xs text-indigo-600 dark:text-indigo-300">{cfg?.nome ?? s.model}</div>
                          </button>
                        </div>
                        {miss > 0 && st !== 'enviado' && <div className="mt-2"><Badge className="bg-amber-100 text-amber-700">{miss} campo(s) vazio(s)</Badge></div>}
                      </div>
                    )
                  })}
                  {col.length === 0 && <p className="px-1 py-4 text-center text-xs text-slate-400">Vazio</p>}
                </div>
              </div>
            )
          })}
        </div>
      )}
      <StudentModal student={open} onClose={() => setOpen(null)} />
    </div>
  )
}

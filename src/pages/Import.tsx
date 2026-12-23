import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { decodeBytes, parseCsv } from '../lib/csv'
import { importRows, type ImportResult } from '../lib/students'
import { useModels } from '../lib/useModels'
import { Button, Card, ErrorNote, Field, PageHeader, Select } from '../components/ui'

export function Import() {
  const { canEdit } = useAuth()
  const qc = useQueryClient()
  const [rows, setRows] = useState<Record<string, string>[]>([])
  const [fileName, setFileName] = useState('')
  const [result, setResult] = useState<ImportResult | null>(null)
  const [model, setModel] = useState('diploma-ead-unicorp')
  const { models } = useModels()

  const run = useMutation({
    mutationFn: () => importRows(rows, model),
    onSuccess: (r) => { setResult(r); setRows([]); qc.invalidateQueries({ queryKey: ['students'] }) },
  })

  async function onFile(f: File | undefined) {
    setResult(null)
    if (!f) return
    setFileName(f.name)
    setRows(parseCsv(decodeBytes(await f.arrayBuffer())))
  }

  const cols = rows[0] ? Object.keys(rows[0]) : []
  return (
    <div className="max-w-4xl">
      <PageHeader title="Importar alunos" subtitle="Suba a planilha do modelo unificado (CSV). Os alunos entram como “Pendente”." />
      {!canEdit && <ErrorNote error={new Error('Seu acesso é só de leitura.')} />}
      <Card className="mb-4">
        <Field label="Modelo de documento" hint={model === 'auto' ? 'Cria um documento para cada modelo que combina com a linha da planilha (pelas colunas preenchidas).' : 'Você pode trocar o modelo de cada aluno depois, no painel.'}>
          <Select value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="auto">Automático — todos os modelos que se aplicam à planilha</option>
            {models.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </Select>
        </Field>
        {model !== 'auto' && (
          <a className="mt-2 inline-block text-sm text-indigo-600 underline" href={`/modelos/${model}/planilha_exemplo.csv`} download>
            Baixar planilha de exemplo deste modelo
          </a>
        )}
      </Card>
      <Card>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
          <Upload size={22} />
          <span className="font-medium">Escolher arquivo .csv</span>
          <span className="text-slate-500">Separador ; ou , — UTF-8 ou Windows-1252. Quem já está no painel (mesmo CPF e curso) é atualizado, não duplicado.</span>
          <input type="file" accept=".csv,text/csv" className="hidden" disabled={!canEdit} onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
      </Card>

      {rows.length > 0 && (
        <Card className="mt-4">
          <div className="mb-3 flex items-center justify-between">
            <div><div className="font-medium">{fileName}</div><div className="text-sm text-slate-500">{rows.length} linha(s) · {cols.length} coluna(s)</div></div>
            <Button disabled={run.isPending || !canEdit} onClick={() => run.mutate()}>{run.isPending ? 'Importando…' : `Importar ${rows.length} aluno(s)`}</Button>
          </div>
          {!cols.includes('NOME') && <ErrorNote error={new Error('A planilha precisa ter a coluna NOME.')} />}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead><tr>{cols.slice(0, 8).map((c) => <th key={c} className="border-b px-2 py-1 font-medium">{c}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i}>{cols.slice(0, 8).map((c) => <td key={c} className="max-w-48 truncate border-b px-2 py-1">{r[c]}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </Card>
      )}
      <div className="mt-4"><ErrorNote error={run.error} /></div>
      {result && (
        <Card className="mt-4">
          <p className="font-medium">Importação concluída</p>
          <p className="mt-1 text-sm text-slate-500">{result.created} novo(s) · {result.updated} atualizado(s) · {result.skipped} ignorado(s) (sem nome ou repetido na planilha).</p>
          <Link to="/" className="mt-2 inline-block text-sm text-indigo-600 underline">Ir para o painel</Link>
        </Card>
      )}
    </div>
  )
}

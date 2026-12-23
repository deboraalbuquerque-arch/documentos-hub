import { useQuery } from '@tanstack/react-query'
import { fetchEmissions } from '../lib/students'
import { fmtDate } from '../lib/format'
import { Card, Empty, ErrorNote, PageHeader } from '../components/ui'

export function Emissions() {
  const { data = [], isLoading, error } = useQuery({ queryKey: ['emissions'], queryFn: fetchEmissions })
  return (
    <div className="max-w-4xl">
      <PageHeader title="Emissões" subtitle="Registro de cada documento gerado, com quem e quando." />
      <ErrorNote error={error} />
      {isLoading ? <p className="text-sm text-slate-500">Carregando…</p> : data.length === 0 ? <Empty title="Nenhum documento emitido ainda" /> : (
        <Card className="!p-0">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b text-xs text-slate-500"><th className="px-4 py-2">Aluno</th><th className="px-4 py-2">Curso</th><th className="px-4 py-2">Arquivo</th><th className="px-4 py-2">Quando</th></tr></thead>
            <tbody>
              {data.map((e) => (
                <tr key={e.id} className="border-b last:border-0">
                  <td className="px-4 py-2">{e.student?.name ?? '—'}</td>
                  <td className="px-4 py-2 text-slate-500">{e.student?.course ?? '—'}</td>
                  <td className="px-4 py-2 text-slate-500">{e.file_name}</td>
                  <td className="px-4 py-2 text-slate-500">{fmtDate(e.issued_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}

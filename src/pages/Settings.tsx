import { Plug } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useModels } from '../lib/useModels'
import { Badge, Card, PageHeader } from '../components/ui'

export function Settings() {
  const { session, roles } = useAuth()
  const { models } = useModels()
  return (
    <div className="max-w-3xl">
      <PageHeader title="Configurações" subtitle="Seu perfil e o que está ligado ao sistema." />
      <div className="space-y-4">
        <Card>
          <h2 className="font-semibold">Perfil</h2>
          <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
            <dt className="text-slate-500">E-mail</dt><dd>{session?.user.email}</dd>
            <dt className="text-slate-500">Papel</dt>
            <dd className="flex gap-1">{roles.map((r) => <Badge key={r}>{r}</Badge>)}</dd>
          </dl>
        </Card>
        <Card>
          <h2 className="flex items-center gap-2 font-semibold"><Plug size={16} /> Modelos e integrações</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {models.map((m) => (
              <li key={m.id} className="flex items-center justify-between"><span>{m.nome}</span><Badge className="bg-emerald-100 text-emerald-700">modelo ativo</Badge></li>
            ))}
            <li className="flex items-center justify-between"><span>Importação por planilha (CSV unificado)</span><Badge className="bg-emerald-100 text-emerald-700">ativo</Badge></li>
            <li className="flex items-center justify-between"><span>Sincronização automática com o SGU</span><Badge>em breve</Badge></li>
            <li className="flex items-center justify-between"><span>Envio ao Google Drive e e-mail ao aluno</span><Badge>em breve</Badge></li>
          </ul>
        </Card>
      </div>
    </div>
  )
}

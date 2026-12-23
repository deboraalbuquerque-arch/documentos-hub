import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, Pencil, Plus, UserCheck, UserX } from 'lucide-react'
import { siteUrl, supabase } from '../lib/supabase'
import { fmtAgo, fmtDate } from '../lib/format'
import type { AppRole } from '../lib/types'
import { useAuth } from '../contexts/AuthContext'
import { Badge, Button, Card, cn, Empty, ErrorNote, Field, Input, Modal, PageHeader, Select } from '../components/ui'

interface Member {
  id: string
  email: string | null
  full_name: string | null
  job_title: string | null
  active: boolean
  invited_at: string | null
  last_sign_in_at: string | null
  created_at: string
  role: AppRole | null
}

export const JOB_TITLES = [
  'Gestor(a) de tráfego', 'Analista de marketing', 'Social media', 'Designer', 'Redator(a)',
  'Coordenador(a) de marketing', 'Diretoria', 'Comercial', 'Outro',
]

export const ROLE_INFO: Record<AppRole, { label: string; desc: string }> = {
  admin: { label: 'Administrador', desc: 'Tudo, inclusive gerenciar acessos e integrações.' },
  editor: { label: 'Editor', desc: 'Cadastra e altera marcas, contas, conteúdos e campanhas.' },
  viewer: { label: 'Leitura', desc: 'Só visualiza dashboards e relatórios.' },
}

const SUGGESTED_ROLE: Record<string, AppRole> = {
  'Gestor(a) de tráfego': 'editor', 'Analista de marketing': 'editor', 'Social media': 'editor',
  'Designer': 'editor', 'Redator(a)': 'editor', 'Coordenador(a) de marketing': 'admin',
  'Diretoria': 'viewer', 'Comercial': 'viewer', 'Outro': 'viewer',
}

async function callManage(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('manage-users', { body: { ...body, redirect_to: siteUrl() } })
  if (error) {
    const ctx = (error as { context?: Response }).context
    const msg = ctx ? (await ctx.json().catch(() => null))?.error : null
    throw new Error(msg ?? error.message)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

function useMembers() {
  return useQuery({
    queryKey: ['members'],
    queryFn: async () => {
      const [{ data: profiles, error: e1 }, { data: roles, error: e2 }] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at'),
        supabase.from('user_roles').select('user_id, role'),
      ])
      if (e1) throw e1
      if (e2) throw e2
      const roleOf = new Map((roles ?? []).map((r) => [r.user_id, r.role as AppRole]))
      return (profiles ?? []).map((p) => ({ ...p, role: roleOf.get(p.id) ?? null })) as Member[]
    },
  })
}

function MemberForm({ member, onDone }: { member?: Member; onDone: () => void }) {
  const qc = useQueryClient()
  const [fullName, setFullName] = useState(member?.full_name ?? '')
  const [email, setEmail] = useState(member?.email ?? '')
  const [jobTitle, setJobTitle] = useState(member?.job_title ?? JOB_TITLES[0])
  const [role, setRole] = useState<AppRole>(member?.role ?? SUGGESTED_ROLE[JOB_TITLES[0]])

  const save = useMutation({
    mutationFn: () => member
      ? callManage({ action: 'update', user_id: member.id, full_name: fullName, job_title: jobTitle, role })
      : callManage({ action: 'invite', email, full_name: fullName, job_title: jobTitle, role }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['members'] }); onDone() },
  })

  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }} className="space-y-4">
      <Field label="Nome"><Input value={fullName} onChange={(e) => setFullName(e.target.value)} required /></Field>
      {!member && <Field label="E-mail" hint="A pessoa recebe um convite neste e-mail para criar a própria senha."><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>}
      <Field label="Cargo">
        <Select value={jobTitle} onChange={(e) => { setJobTitle(e.target.value); if (!member) setRole(SUGGESTED_ROLE[e.target.value] ?? 'viewer') }}>
          {JOB_TITLES.map((j) => <option key={j}>{j}</option>)}
        </Select>
      </Field>
      <div className="space-y-2">
        <span className="text-sm font-medium">Permissão</span>
        {(Object.keys(ROLE_INFO) as AppRole[]).map((r) => (
          <label key={r} className={cn('flex cursor-pointer gap-3 rounded-lg border p-3 text-sm',
            role === r ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-slate-700')}>
            <input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} className="mt-0.5" />
            <span><span className="font-medium">{ROLE_INFO[r].label}</span><span className="block text-slate-500">{ROLE_INFO[r].desc}</span></span>
          </label>
        ))}
      </div>
      <ErrorNote error={save.error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>Cancelar</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : member ? 'Salvar' : 'Enviar convite'}</Button>
      </div>
    </form>
  )
}

export function Access() {
  const { session } = useAuth()
  const qc = useQueryClient()
  const { data: members = [], isLoading, error } = useMembers()
  const [editing, setEditing] = useState<Member | 'new' | null>(null)
  const [notice, setNotice] = useState('')

  const action = useMutation({
    mutationFn: callManage,
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['members'] })
      setNotice(vars.action === 'resend' ? 'Convite reenviado.' : 'Acesso atualizado.')
    },
  })

  const status = (m: Member) => !m.active ? { label: 'Desativado', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' }
    : !m.last_sign_in_at ? { label: 'Convite pendente', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' }
    : { label: 'Ativo', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' }

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Acessos"
        subtitle="Convide a equipe e defina o que cada pessoa pode fazer. Só administradores veem esta tela."
        actions={<Button onClick={() => { setNotice(''); setEditing('new') }}><Plus size={16} />Novo acesso</Button>}
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {(Object.keys(ROLE_INFO) as AppRole[]).map((r) => (
          <Card key={r} className="p-4">
            <div className="text-sm font-medium">{ROLE_INFO[r].label} <span className="text-slate-400">· {members.filter((m) => m.active && m.role === r).length}</span></div>
            <div className="text-xs text-slate-500">{ROLE_INFO[r].desc}</div>
          </Card>
        ))}
      </div>
      {notice && <p className="mb-3 text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
      <ErrorNote error={error ?? action.error} />
      {isLoading ? <p className="text-sm text-slate-500">Carregando…</p> : members.length === 0 ? <Empty title="Ninguém cadastrado ainda" /> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500"><tr>
              <th className="p-3">Pessoa</th><th className="p-3">Cargo</th><th className="p-3">Permissão</th><th className="p-3">Situação</th><th className="p-3">Último acesso</th><th />
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {members.map((m) => {
                const st = status(m)
                const me = m.id === session?.user.id
                return (
                  <tr key={m.id} className={cn(!m.active && 'opacity-60')}>
                    <td className="p-3"><div className="font-medium">{m.full_name || '—'}{me && <span className="ml-1 text-xs text-slate-400">(você)</span>}</div><div className="text-xs text-slate-500">{m.email}</div></td>
                    <td className="p-3">{m.job_title || '—'}</td>
                    <td className="p-3">{m.role ? <Badge>{ROLE_INFO[m.role].label}</Badge> : <span className="text-slate-400">sem acesso</span>}</td>
                    <td className="p-3"><span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', st.cls)}>{st.label}</span></td>
                    <td className="p-3" title={fmtDate(m.last_sign_in_at)}>{m.last_sign_in_at ? fmtAgo(m.last_sign_in_at) : '—'}</td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        <button title="Editar" onClick={() => { setNotice(''); setEditing(m) }} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil size={16} /></button>
                        {m.active && !m.last_sign_in_at && m.email && (
                          <button title="Reenviar convite" disabled={action.isPending} onClick={() => action.mutate({ action: 'resend', email: m.email })} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Mail size={16} /></button>
                        )}
                        {!me && (m.active ? (
                          <button title="Desativar acesso" disabled={action.isPending} onClick={() => confirm(`Desativar o acesso de ${m.full_name || m.email}? A pessoa não consegue mais entrar.`) && action.mutate({ action: 'update', user_id: m.id, active: false })} className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"><UserX size={16} /></button>
                        ) : (
                          <button title="Reativar acesso" disabled={action.isPending} onClick={() => action.mutate({ action: 'update', user_id: m.id, active: true, role: 'viewer' })} className="rounded p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-500/10"><UserCheck size={16} /></button>
                        ))}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>
      )}
      <p className="mt-3 text-xs text-slate-500">Toda criação, alteração e desativação de acesso fica registrada no log de auditoria.</p>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Novo acesso' : 'Editar acesso'}>
        {editing !== null && <MemberForm member={editing === 'new' ? undefined : editing} onDone={() => { setEditing(null); if (editing === 'new') setNotice('Convite enviado por e-mail.') }} />}
      </Modal>
    </div>
  )
}

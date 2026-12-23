import { useState, type FormEvent, type ReactNode } from 'react'
import { siteUrl, supabase, supabaseConfigured } from '../lib/supabase'
import { Button, Card, ErrorNote, Field, Input } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-full place-items-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <img src="/brand/grupo-vertical-laranja.svg" alt="Grupo UNICORP" className="mx-auto mb-4 h-28 w-auto dark:hidden" />
          <img src="/brand/grupo-vertical-branca.svg" alt="Grupo UNICORP" className="mx-auto mb-4 hidden h-28 w-auto dark:block" />
          <h1 className="text-xl font-semibold">Documentos Hub</h1>
          <p className="text-sm text-slate-500">Emissão de documentos acadêmicos do Grupo UNICORP</p>
        </div>
        <Card>{children}</Card>
      </div>
    </div>
  )
}

export function Login() {
  const [mode, setMode] = useState<'entrar' | 'esqueci'>('entrar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null); setInfo('')
    if (mode === 'entrar') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setError(error.message === 'Invalid login credentials' ? new Error('E-mail ou senha incorretos.') : error)
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: siteUrl() })
      if (error) setError(error)
      else setInfo('Se esse e-mail tiver acesso, você vai receber um link para criar uma nova senha.')
    }
    setBusy(false)
  }

  return (
    <Shell>
      {!supabaseConfigured && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          Supabase não configurado. Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (veja o README).
        </p>
      )}
      <form onSubmit={submit} className="space-y-4">
        <Field label="E-mail"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></Field>
        {mode === 'entrar' && (
          <Field label="Senha"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></Field>
        )}
        <ErrorNote error={error} />
        {info && <p className="text-sm text-emerald-700 dark:text-emerald-300">{info}</p>}
        <Button type="submit" disabled={busy} className="w-full">{mode === 'entrar' ? 'Entrar' : 'Enviar link'}</Button>
      </form>
      <button onClick={() => { setMode(mode === 'entrar' ? 'esqueci' : 'entrar'); setError(null); setInfo('') }} className="mt-4 w-full text-center text-sm text-indigo-600 hover:underline">
        {mode === 'entrar' ? 'Esqueci minha senha' : 'Voltar para o login'}
      </button>
      <p className="mt-4 text-center text-xs text-slate-500">O acesso é feito por convite de um administrador.</p>
    </Shell>
  )
}

export function SetPassword() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password !== confirm) { setError(new Error('As senhas não conferem.')); return }
    setBusy(true); setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) setError(error); else setDone(true)
    setBusy(false)
  }

  return (
    <Shell>
      <h2 className="mb-1 font-semibold">Defina sua senha</h2>
      <p className="mb-4 text-sm text-slate-500">Escolha uma senha com pelo menos 8 caracteres para entrar no Documentos Hub.</p>
      {done ? (
        <SetPasswordDone />
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nova senha"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" /></Field>
          <Field label="Repita a senha"><Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" /></Field>
          <ErrorNote error={error} />
          <Button type="submit" disabled={busy} className="w-full">Salvar senha</Button>
        </form>
      )}
    </Shell>
  )
}

function SetPasswordDone() {
  const { passwordSet } = useAuth()
  return (
    <div className="space-y-4">
      <p className="text-sm text-emerald-700 dark:text-emerald-300">Senha salva.</p>
      <Button className="w-full" onClick={() => { history.replaceState(null, '', '/'); passwordSet() }}>Entrar no Documentos Hub</Button>
    </div>
  )
}

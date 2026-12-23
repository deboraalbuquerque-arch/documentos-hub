import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { Layout } from './components/Layout'
import { Button, Card } from './components/ui'
import { Login, SetPassword } from './pages/Login'
import { Access } from './pages/Access'
import { Settings } from './pages/Settings'
import { Board } from './pages/Board'
import { Import } from './pages/Import'
import { Emissions } from './pages/Emissions'

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } })

function NoAccess() {
  const { session, signOut } = useAuth()
  return (
    <div className="grid min-h-full place-items-center p-6">
      <Card className="max-w-sm text-center">
        <h1 className="font-semibold">Acesso pendente</h1>
        <p className="mt-2 text-sm text-slate-500">
          A conta {session?.user.email} ainda não tem papel atribuído. Peça a um administrador para liberar seu acesso.
        </p>
        <Button variant="secondary" className="mt-4" onClick={signOut}>Sair</Button>
      </Card>
    </div>
  )
}

function Gate() {
  const { session, roles, loading, needsPassword, isAdmin } = useAuth()
  if (loading) return <div className="grid h-full place-items-center text-sm text-slate-500">Carregando…</div>
  if (!session) return <Login />
  if (needsPassword) return <SetPassword />
  if (roles.length === 0) return <NoAccess />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Board />} />
        <Route path="importar" element={<Import />} />
        <Route path="emissoes" element={<Emissions />} />
        <Route path="configuracoes" element={<Settings />} />
        {isAdmin && <Route path="acessos" element={<Access />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Gate />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { AppRole } from '../lib/types'

interface AuthState {
  session: Session | null
  roles: AppRole[]
  loading: boolean
  isAdmin: boolean
  canEdit: boolean
  needsPassword: boolean
  passwordSet: () => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [roles, setRoles] = useState<AppRole[]>([])
  const [loading, setLoading] = useState(true)
  const [needsPassword, setNeedsPassword] = useState(() => sessionStorage.getItem('dh.needsPassword') === '1')

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setNeedsPassword(true)
      setSession(s)
    })
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setLoading(false)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) { setRoles([]); return }
    setLoading(true)
    supabase.from('user_roles').select('role').eq('user_id', session.user.id)
      .then(({ data }) => {
        setRoles((data ?? []).map((r) => r.role as AppRole))
        setLoading(false)
      })
  }, [session])

  const value: AuthState = {
    session, roles, loading,
    isAdmin: roles.includes('admin'),
    canEdit: roles.includes('admin') || roles.includes('editor'),
    needsPassword,
    passwordSet: () => { sessionStorage.removeItem('dh.needsPassword'); setNeedsPassword(false) },
    signOut: async () => { await supabase.auth.signOut() },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fora do AuthProvider')
  return ctx
}

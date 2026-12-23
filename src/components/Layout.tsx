import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { LogOut, Moon, Sun } from 'lucide-react'
import { MODULES } from '../lib/modules'
import { useAuth } from '../contexts/AuthContext'
import { cn } from './ui'

function useTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem('dh.theme') === 'dark')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('dh.theme', dark ? 'dark' : 'light')
  }, [dark])
  return { dark, toggle: () => setDark((d) => !d) }
}

export function Layout() {
  const { session, signOut, isAdmin } = useAuth()
  const { dark, toggle } = useTheme()
  const items = MODULES.filter((m) => !m.adminOnly || isAdmin)

  return (
    <div className="flex h-full">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex dark:border-slate-800 dark:bg-slate-900">
        <div className="px-5 pb-3 pt-5">
          <img src="/brand/grupo-horizontal-laranja.svg" alt="Grupo UNICORP" className="h-9 w-auto dark:hidden" />
          <img src="/brand/grupo-horizontal-branca.png" alt="Grupo UNICORP" className="hidden h-9 w-auto dark:block" />
          <div className="mt-2 text-xs font-medium uppercase tracking-wider text-slate-500">Documentos Hub</div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
          {items.map((m) => (
            <NavLink
              key={m.path}
              to={m.path}
              end={m.path === '/'}
              className={({ isActive }) => cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition',
                isActive ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
              )}
            >
              <m.icon size={18} />
              <span className="flex-1">{m.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800">
          <div className="truncate px-2">{session?.user.email}</div>
          <button onClick={signOut} className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">
            <LogOut size={14} /> Sair
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/80 px-6 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
          <nav className="flex gap-1 md:hidden">
            {items.map((m) => (
              <NavLink key={m.path} to={m.path} end={m.path === '/'} aria-label={m.label}
                className={({ isActive }) => cn('rounded-lg p-2', isActive ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15' : 'text-slate-500')}>
                <m.icon size={18} />
              </NavLink>
            ))}
          </nav>
          <span className="hidden text-sm text-slate-500 md:block">Emissão de documentos acadêmicos</span>
          <button onClick={toggle} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Alternar tema">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </header>
        <main className="flex-1 overflow-y-auto p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

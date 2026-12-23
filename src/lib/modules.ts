import { History, LayoutDashboard, Settings, Upload, Users, type LucideIcon } from 'lucide-react'

export interface ModuleDef { path: string; label: string; icon: LucideIcon; adminOnly?: boolean }

export const MODULES: ModuleDef[] = [
  { path: '/', label: 'Painel', icon: LayoutDashboard },
  { path: '/importar', label: 'Importar alunos', icon: Upload },
  { path: '/emissoes', label: 'Emissões', icon: History },
  { path: '/acessos', label: 'Acessos', icon: Users, adminOnly: true },
  { path: '/configuracoes', label: 'Configurações', icon: Settings },
]

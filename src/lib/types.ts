export type AppRole = 'admin' | 'editor' | 'viewer'

export const STATUSES = ['pendente', 'conferido', 'emitido', 'enviado'] as const
export type DocStatus = (typeof STATUSES)[number]

export const STATUS_LABEL: Record<DocStatus, string> = {
  pendente: 'Pendente',
  conferido: 'Conferido',
  emitido: 'Emitido',
  enviado: 'Enviado',
}

export const STATUS_HINT: Record<DocStatus, string> = {
  pendente: 'Importado, ainda com dados a conferir.',
  conferido: 'Dados conferidos; pronto para emitir.',
  emitido: 'Documento gerado.',
  enviado: 'Entregue ao aluno.',
}

export type StudentData = Record<string, string>

export interface Student {
  id: string
  name: string
  cpf: string | null
  course: string | null
  matricula: string | null
  model: string
  status: DocStatus
  data: StudentData
  source: 'csv' | 'sgu' | 'manual'
  notes: string | null
  created_at: string
  updated_at: string
}

export interface StudentEvent {
  id: number
  student_id: string
  user_id: string | null
  kind: string
  from_status: DocStatus | null
  to_status: DocStatus | null
  note: string | null
  created_at: string
}

export interface Emission {
  id: string
  student_id: string
  model: string
  file_name: string
  issued_at: string
  student?: { name: string; course: string | null } | null
}

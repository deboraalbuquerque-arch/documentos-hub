import { format, formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export const fmtDate = (d: string | null | undefined) =>
  d ? format(new Date(d), "dd/MM/yyyy HH:mm", { locale: ptBR }) : '—'

export const fmtAgo = (d: string | null | undefined) =>
  d ? formatDistanceToNow(new Date(d), { locale: ptBR, addSuffix: true }) : 'nunca'

export const fmtNumber = (n: number) => new Intl.NumberFormat('pt-BR').format(n)

export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export const PLATFORM_LABEL: Record<string, string> = {
  instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok',
  linkedin: 'LinkedIn', youtube: 'YouTube', meta: 'Meta Ads', google: 'Google Ads', outro: 'Outro',
}

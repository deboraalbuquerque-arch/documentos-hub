import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && anonKey)

// Links de convite e de redefinição de senha chegam com "type=invite" ou "type=recovery" no endereço.
// Guardamos isso antes do cliente ler e limpar o endereço, para pedir que a pessoa defina a senha.
const hash = typeof window !== 'undefined' ? window.location.hash : ''
if (/type=(invite|recovery)/.test(hash)) sessionStorage.setItem('dh.needsPassword', '1')

// Só a chave pública (anon) fica no front-end. Tokens de APIs externas ficam no servidor.
export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing-key')

export const siteUrl = () => window.location.origin

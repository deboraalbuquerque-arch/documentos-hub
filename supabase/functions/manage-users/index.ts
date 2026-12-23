// Marketing Hub — gestão de acessos (Supabase Edge Function)
// Só administradores podem chamar. A chave de serviço fica no servidor, nunca no navegador.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const ROLES = ['admin', 'editor', 'viewer']
const BAN_FOREVER = '876000h'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

    // Quem está chamando?
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: caller } = await service.auth.getUser(token)
    if (!caller?.user) return json({ error: 'Sessão inválida.' }, 401)
    const { data: isAdmin } = await service.from('user_roles').select('id').eq('user_id', caller.user.id).eq('role', 'admin').maybeSingle()
    if (!isAdmin) return json({ error: 'Apenas administradores podem gerenciar acessos.' }, 403)

    const body = await req.json()
    const audit = (action: string, entity_id: string, details: unknown) =>
      service.from('audit_logs').insert({ user_id: caller.user.id, action, entity: 'acessos', entity_id, details })

    if (body.action === 'invite') {
      const email = String(body.email ?? '').trim().toLowerCase()
      const role = String(body.role ?? 'viewer')
      if (!email.includes('@')) return json({ error: 'E-mail inválido.' }, 400)
      if (!ROLES.includes(role)) return json({ error: 'Papel inválido.' }, 400)
      const { data, error } = await service.auth.admin.inviteUserByEmail(email, {
        data: { full_name: body.full_name ?? null, job_title: body.job_title ?? null },
        redirectTo: body.redirect_to,
      })
      if (error) return json({ error: error.message }, 400)
      const id = data.user.id
      await service.from('profiles').upsert({ id, email, full_name: body.full_name ?? null, job_title: body.job_title ?? null, invited_at: new Date().toISOString(), active: true })
      await service.from('user_roles').delete().eq('user_id', id)
      await service.from('user_roles').insert({ user_id: id, role })
      await audit('convite', id, { email, role, job_title: body.job_title })
      return json({ ok: true, user_id: id })
    }

    if (body.action === 'resend') {
      const email = String(body.email ?? '').trim().toLowerCase()
      const { error } = await service.auth.admin.inviteUserByEmail(email, { redirectTo: body.redirect_to })
      if (error) {
        // Usuário já aceitou o convite: manda link de redefinição de senha
        const r = await service.auth.resetPasswordForEmail(email, { redirectTo: body.redirect_to })
        if (r.error) return json({ error: r.error.message }, 400)
      }
      await audit('reenvio_convite', email, {})
      return json({ ok: true })
    }

    if (body.action === 'update') {
      const id = String(body.user_id ?? '')
      if (!id) return json({ error: 'Usuário não informado.' }, 400)
      if (id === caller.user.id && (body.active === false || (body.role && body.role !== 'admin')))
        return json({ error: 'Você não pode remover o seu próprio acesso de administrador.' }, 400)

      const patch: Record<string, unknown> = {}
      if (body.full_name !== undefined) patch.full_name = body.full_name
      if (body.job_title !== undefined) patch.job_title = body.job_title
      if (body.active !== undefined) patch.active = Boolean(body.active)
      if (Object.keys(patch).length) await service.from('profiles').update(patch).eq('id', id)

      if (body.role !== undefined) {
        if (!ROLES.includes(body.role)) return json({ error: 'Papel inválido.' }, 400)
        await service.from('user_roles').delete().eq('user_id', id)
        await service.from('user_roles').insert({ user_id: id, role: body.role })
      }
      if (body.active === false) {
        await service.from('user_roles').delete().eq('user_id', id)
        await service.auth.admin.updateUserById(id, { ban_duration: BAN_FOREVER })
      }
      if (body.active === true) {
        await service.auth.admin.updateUserById(id, { ban_duration: 'none' })
        const { data: has } = await service.from('user_roles').select('id').eq('user_id', id)
        if (!has?.length) await service.from('user_roles').insert({ user_id: id, role: body.role ?? 'viewer' })
      }
      await audit('alteracao_acesso', id, body)
      return json({ ok: true })
    }

    return json({ error: 'Ação desconhecida.' }, 400)
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})

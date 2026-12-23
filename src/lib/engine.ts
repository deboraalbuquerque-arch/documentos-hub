// Motor genérico de modelos .docx: campos {{CAMPO}}, campos MERGEFIELD do Word e tabelas repetidas por lista.
import JSZip from 'jszip'
import type { StudentData } from './types'
import { parseDisciplines, templateValues } from './diploma'

export interface ListDef { coluna: string; campos: string[] }
export interface ModelCfg {
  id: string
  nome: string
  campos: string[]
  nomeArquivo?: string
  requer?: string[]
  exceto?: string[]
  listas?: Record<string, ListDef>
  catalogo?: { arquivo: string; colunaCurso: string }
  auto?: string[]
  preset?: 'unicorp'
  deteccao?: boolean
}

interface Course {
  nome: string; eixo: string; cargaHorariaTexto: string; cbo: string; perfil: string
  disciplinas: { nome: string; ch: number }[]
}

/* ---------- Registro de modelos ---------- */
let indexCache: Promise<ModelCfg[]> | null = null
export function loadModels(): Promise<ModelCfg[]> {
  indexCache ??= fetch('/modelos/index.json').then((r) => {
    if (!r.ok) throw new Error('Não foi possível carregar a lista de modelos.')
    return r.json() as Promise<ModelCfg[]>
  })
  return indexCache
}

let catalogCache: Promise<Course[]> | null = null
const loadCatalog = () => (catalogCache ??= fetch('/modelos/catalogo-cursos.json').then((r) => r.json() as Promise<Course[]>))

const templates = new Map<string, Promise<ArrayBuffer>>()
function loadTemplate(id: string): Promise<ArrayBuffer> {
  if (!templates.has(id)) {
    templates.set(id, fetch(`/modelos/${id}/modelo.docx`).then((r) => {
      if (!r.ok) throw new Error('Modelo não encontrado: ' + id)
      return r.arrayBuffer()
    }))
  }
  return templates.get(id)!
}

/* ---------- Texto ---------- */
export const norm = (s: string) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[_\s]+/g, ' ').replace(/[^a-z0-9 ªº]/g, '').trim()
const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const baseName = (campo: string) => campo.replace(/^\{\{|\}\}$/g, '').trim()

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const hojeExtenso = (d: Date) => `${d.getDate()}${d.getDate() === 1 ? 'º' : ''} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`

/* ---------- Catálogo de cursos ---------- */
const PREFIXO_CURSO = /^\s*t[eé?]cnic[oa?]\s+(por\s+compet[eê?]ncias?\s+)?(em|de|do|da)\s+/i
async function findCourse(valor: string): Promise<Course | null> {
  const n = norm(String(valor ?? '').replace(PREFIXO_CURSO, ''))
  if (!n) return null
  const cat = await loadCatalog()
  return cat.find((c) => norm(c.nome) === n) ?? cat.find((c) => norm(c.nome).startsWith(n) || n.startsWith(norm(c.nome))) ?? null
}
const courseValues = (c: Course): Record<string, string> => ({
  CURSO: c.nome, CURSO_TITULO: 'TÉCNICO EM ' + c.nome.toLocaleUpperCase('pt-BR'), EIXO: c.eixo,
  PERFIL: c.perfil, CBO: c.cbo, CARGA_HORARIA_TOTAL: c.cargaHorariaTexto,
})

/* ---------- Listas ---------- */
export interface ListItem { [k: string]: string }
export function readList(texto: string, campos: string[]): ListItem[] {
  const t = String(texto ?? '')
  if (campos[0] === 'nome' && /\(\s*\d+\s*h\s*\)/i.test(t)) {
    return t.split(/\r?\n|\s\|\s/).map((l) => l.trim()).filter(Boolean).map((l) => {
      const m = /^(.*?)\s*\(\s*(\d+)\s*h\s*\)\s*(?:-\s*([\d.,]+))?\s*$/i.exec(l)
      const it: ListItem = Object.fromEntries(campos.map((c) => [c, '']))
      if (m) { it[campos[0]] = m[1].trim(); it[campos[1]] = m[2] + ' h'; if (campos[2]) it[campos[2]] = (m[3] ?? '').replace('.', ',') } else it[campos[0]] = l
      return it
    })
  }
  return t.split(/\r?\n|\s\/\/\s/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const p = l.split('|').map((x) => x.trim())
    return Object.fromEntries(campos.map((c, i) => [c, p[i] ?? '']))
  })
}

/* ---------- Valores dos campos ---------- */
const ALIAS: Record<string, string> = {
  REGISTRO_NUMERO: 'NUMERO_REGISTRO', SISTEC_CODE: 'CODIGO_SISTEC', CH_TOTAL: 'CARGA_HORARIA_TOTAL',
  RESOLUCAO: 'RESOLUCAO_REF_EXTENSO', Nome_do_Aluno: 'NOME',
}
const DERIVED: Record<string, (d: Record<string, string>) => string> = {
  ESPECIALIZACAO_TITULO: (d) => (d.ESPECIALIZACAO ? 'ESPECIALIZAÇÃO TÉCNICA EM ' + d.ESPECIALIZACAO.toLocaleUpperCase('pt-BR') : ''),
  RESOLUCAO_REF_CURTA: (d) => (d.RESOLUCAO_NUMERO ? 'Res. CEE/PA nº ' + d.RESOLUCAO_NUMERO : ''),
  CURSO_TITULO: (d) => (d.CURSO ? 'TÉCNICO EM ' + d.CURSO.replace(PREFIXO_CURSO, '').toLocaleUpperCase('pt-BR') : ''),
}

function lookup(data: StudentData, base: string): string {
  const keys = Object.keys(data)
  const find = (name: string) => {
    const n = norm(name)
    return keys.find((k) => norm(k) === n)
  }
  const k = find(base) ?? (ALIAS[base] ? find(ALIAS[base]) : undefined) ?? find(base.replace(/^M_/i, ''))
    ?? (norm(base) === 'nome' ? find('Nome_do_Aluno') : undefined)
  return k ? String(data[k] ?? '').trim() : ''
}

/** Campos que o usuário preenche (o resto é calculado: data de hoje, títulos, dados do catálogo). */
export function editableFields(cfg: ModelCfg): string[] {
  const calc = new Set<string>(['DATA_EMISSAO_EXTENSO', ...Object.keys(DERIVED), ...(cfg.catalogo ? (cfg.auto ?? []).map(baseName) : [])])
  const out: string[] = []
  for (const c of cfg.campos) {
    const b = baseName(c)
    if (calc.has(b) && !(b === 'CURSO_TITULO' && cfg.preset)) continue
    out.push(b)
  }
  if (cfg.catalogo?.colunaCurso && !out.includes(cfg.catalogo.colunaCurso)) out.unshift(cfg.catalogo.colunaCurso)
  for (const l of Object.values(cfg.listas ?? {})) if (!out.includes(l.coluna)) out.push(l.coluna)
  return [...new Set(out)]
}

export const missingFor = (cfg: ModelCfg, data: StudentData) =>
  editableFields(cfg).filter((f) => !lookup(data, f))

/** Detecção automática: a linha serve a este modelo? (mesma regra do Sistema de Certificados) */
export function appliesTo(cfg: ModelCfg, data: StudentData): boolean {
  if (!cfg.requer || cfg.deteccao === false) return false
  if (!lookup(data, 'NOME')) return false
  return cfg.requer.every((c) => lookup(data, c)) && !(cfg.exceto ?? []).some((c) => lookup(data, c))
}

/* ---------- Preenchimento do .docx ---------- */
const FIELD_RE = /<w:r(?: [^>]*)?>(?:(?!<w:r[ >]).)*?<w:fldChar w:fldCharType="begin"\/>.*?<w:fldChar w:fldCharType="end"\/><\/w:r>/gs
const SIMPLE_RE = /<w:fldSimple w:instr="([^"]*)"[^>]*>(.*?)<\/w:fldSimple>/gs
const PH_RE = /\{\{\s*([^{}]+?)\s*\}\}/g
const isPart = (n: string) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n)

const mergeName = (instr: string) => /MERGEFIELD\s+"?([^\s"\\]+)"?/i.exec(unesc(instr))?.[1] ?? null
const instrOf = (xml: string) => [...xml.matchAll(/<w:instrText[^>]*>([^<]*)<\/w:instrText>/g)].map((x) => x[1]).join('')

type Getter = (campo: string) => string

function fillXml(xml: string, get: Getter): string {
  xml = xml.replace(FIELD_RE, (m) => {
    const name = mergeName(instrOf(m)); if (!name) return m
    const sep = m.indexOf('w:fldCharType="separate"')
    const after = sep >= 0 ? m.slice(sep) : m
    const run = [...after.matchAll(/<w:r(?: [^>]*)?>(?:(?!<w:r[ >]).)*?<\/w:r>/gs)].map((r) => r[0]).find((r) => r.includes('<w:t')) ?? m
    const rpr = /<w:rPr>.*?<\/w:rPr>/s.exec(run)?.[0] ?? ''
    return `<w:r>${rpr}<w:t xml:space="preserve">${esc(get(name))}</w:t></w:r>`
  })
  xml = xml.replace(SIMPLE_RE, (m, instr: string, inner: string) => {
    const name = mergeName(instr); if (!name) return m
    const rpr = /<w:rPr>.*?<\/w:rPr>/s.exec(inner)?.[0] ?? ''
    return `<w:r>${rpr}<w:t xml:space="preserve">${esc(get(name))}</w:t></w:r>`
  })
  xml = xml.replace(/(<w:t[^>]*>)([^<]*)(<\/w:t>)/g, (m, _a: string, t: string, c: string) => {
    if (!t.includes('{{')) return m
    return '<w:t xml:space="preserve">' + esc(unesc(t).replace(PH_RE, (_, n: string) => get('{{' + n.trim() + '}}'))) + c
  })
  xml = xml.replace(/<w:p[ >].*?<\/w:p>/gs, (p) => {
    const ts = [...p.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)]
    if (ts.length < 2) return p
    const full = ts.map((x) => unesc(x[1])).join('')
    if (!full.includes('{{')) return p
    const novo = full.replace(PH_RE, (_, n: string) => get('{{' + n.trim() + '}}'))
    let i = 0
    return p.replace(/<w:t[^>]*>([^<]*)<\/w:t>/g, () => (i++ === 0 ? '<w:t xml:space="preserve">' + esc(novo) + '</w:t>' : '<w:t></w:t>'))
  })
  return xml
}

function expandLoops(xml: string, loops: Record<string, ListItem[]>): string {
  const keys = Object.keys(loops)
  if (!keys.length) return xml
  return xml.replace(/<w:tr[ >](?:(?!<w:tr[ >]).)*?<\/w:tr>/gs, (row) => {
    const key = keys.find((k) => row.includes('{{' + k + '_'))
    if (!key) return row
    const items = loops[key]
    let base = row
    if (items.length > 16) {
      const mar = Math.max(6, 56 - (items.length - 16) * 5)
      base = base.replace(/(<w:top w:w=")56(" w:type="dxa"\/>(?:<w:left [^>]*\/>)<w:bottom w:w=")56(")/g, `$1${mar}$2${mar}$3`)
    }
    const re = new RegExp('\\{\\{' + key + '_([A-Za-z_]+)\\}\\}', 'g')
    return items.map((it, k) => base.replace(re, (_, f: string) => {
      const lf = f.toLowerCase()
      return esc(lf === 'n' && it.n == null ? String(k + 1).padStart(2, '0') : (it[lf] ?? ''))
    })).join('')
  })
}

export function fileNameFor(cfg: ModelCfg, data: StudentData): string {
  const padrao = cfg.nomeArquivo || 'DOCUMENTO - {{NOME}}'
  const nome = padrao.replace(PH_RE, (_, c: string) => lookup(data, c.trim()) || '')
  return (nome.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'DOCUMENTO') + '.docx'
}

export async function buildDocument(cfg: ModelCfg, data: StudentData, date = new Date()): Promise<{ blob: Blob; fileName: string }> {
  const course = cfg.catalogo ? await findCourse(lookup(data, cfg.catalogo.colunaCurso)) : null
  if (cfg.catalogo && !course) throw new Error(`Curso "${lookup(data, cfg.catalogo.colunaCurso) || '(vazio)'}" não encontrado no catálogo de cursos.`)

  const loops: Record<string, ListItem[]> = {}
  if (course) loops.DISC = course.disciplinas.map((d) => ({ nome: d.nome, ch: d.ch + ' h' }))
  for (const [key, def] of Object.entries(cfg.listas ?? {})) {
    if (cfg.preset === 'unicorp' && key === 'DISC') {
      const items = parseDisciplines(lookup(data, def.coluna))
      loops.DISC = items.length ? items.map((d) => ({ ...d })) : [{ nome: '-', ch: '-', nota: '-' }]
    } else loops[key] = readList(lookup(data, def.coluna), def.campos)
  }

  const preset = cfg.preset === 'unicorp' ? templateValues(data, date) : null
  const cv = course ? courseValues(course) : null
  const flat: Record<string, string> = Object.fromEntries(Object.keys(data).map((k) => [k, String(data[k] ?? '')]))
  const get: Getter = (campo) => {
    const b = baseName(campo)
    if (preset) return preset[b] ?? ''
    if (cv && b in cv) return cv[b]
    const v = lookup(data, b)
    if (v) return v
    if (DERIVED[b]) return DERIVED[b](flat)
    if (b === 'DATA_EMISSAO_EXTENSO') return hojeExtenso(date)
    return ''
  }

  const zip = await JSZip.loadAsync(await loadTemplate(cfg.id))
  for (const path of Object.keys(zip.files)) {
    if (isPart(path)) {
      const xml = await zip.file(path)!.async('string')
      zip.file(path, fillXml(expandLoops(xml, loops), get))
    } else if (path === 'word/settings.xml') {
      zip.file(path, (await zip.file(path)!.async('string')).replace(/<w:mailMerge>.*?<\/w:mailMerge>/s, ''))
    }
  }
  const blob = await zip.generateAsync({
    type: 'blob', compression: 'DEFLATE',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
  return { blob, fileName: fileNameFor(cfg, data) }
}

import JSZip from 'jszip'
import type { StudentData } from './types'

export const MODEL_ID = 'diploma-ead-unicorp'
export const MODEL_NAME = 'Diploma EaD Unicorp (3 páginas)'
const TEMPLATE_URL = '/modelos/diploma-ead-unicorp.docx'

/** Campos que identificam o aluno e o curso: sem eles não há o que conferir. */
export const CORE_FIELDS: [string, string][] = [
  ['NOME', 'Nome'], ['CPF', 'CPF'], ['RG', 'RG'], ['FILIACAO', 'Filiação'],
  ['DATA_NASCIMENTO', 'Data de nascimento'], ['NATURALIDADE', 'Naturalidade'], ['NACIONALIDADE', 'Nacionalidade'],
  ['MATRICULA', 'Matrícula'], ['DATA_MATRICULA', 'Data da matrícula'], ['DATA_CONCLUSAO', 'Data de conclusão'],
  ['MEDIA_FINAL', 'Média final'], ['SITUACAO', 'Situação'],
  ['CURSO', 'Curso'], ['EIXO', 'Eixo tecnológico'], ['CARGA_HORARIA_TOTAL', 'Carga horária total'],
  ['PERFIL', 'Perfil profissional'], ['CBO', 'CBO'], ['DISCIPLINAS', 'Disciplinas'],
  ['ANO_ENSINO_MEDIO', 'Ano do ensino médio'], ['ESCOLA_ANTERIOR', 'Escola anterior'],
]

/** Campos do registro do diploma (livro, folha, SISTEC…), normalmente preenchidos pela secretaria. */
export const REGISTRO_FIELDS: [string, string][] = [
  ['NUMERO_REGISTRO', 'Nº do registro'], ['LIVRO', 'Livro'], ['FOLHA', 'Folha'], ['DATA_REGISTRO', 'Data do registro'],
  ['CODIGO_SISTEC', 'Código SISTEC'], ['CODIGO_VERIFICACAO', 'Código de verificação'],
]

export const FIELD_LABEL: Record<string, string> = Object.fromEntries([...CORE_FIELDS, ...REGISTRO_FIELDS, ['POLO', 'Polo'], ['DATA_EMISSAO_EXTENSO', 'Data de emissão']])

const empty = (v: string | undefined) => !v || !v.trim() || v.trim() === '-'

export function missingFields(data: StudentData) {
  return {
    core: CORE_FIELDS.filter(([k]) => empty(data[k])).map(([k, l]) => ({ key: k, label: l })),
    registro: REGISTRO_FIELDS.filter(([k]) => empty(data[k])).map(([k, l]) => ({ key: k, label: l })),
  }
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const extenso = (d: Date) => `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`

function extensoFromBr(s: string | undefined): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((s ?? '').trim())
  return m ? extenso(new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]))) : ''
}

function grade(x: string): string {
  const n = Number(x.replace(',', '.'))
  return Number.isFinite(n) ? n.toFixed(1).replace('.', ',') : x.trim()
}

export interface Discipline { nome: string; ch: string; nota: string }

export function parseDisciplines(raw: string | undefined): Discipline[] {
  return (raw ?? '').split('|').map((s) => s.trim()).filter(Boolean).flatMap((it) => {
    const m = /^(.*?)\s*\(\s*(\d+)\s*h\s*\)\s*-\s*([\d.,]+)/i.exec(it)
    return m ? [{ nome: m[1].trim().toUpperCase(), ch: `${m[2]} H/A`, nota: grade(m[3]) }] : []
  })
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s)
const dash = (s: string | undefined) => (empty(s) ? '-' : (s as string).trim())

export function templateValues(d: StudentData, emissao: Date): Record<string, string> {
  const ch = (d.CARGA_HORARIA_TOTAL ?? '').trim()
  return {
    EIXO: dash(d.EIXO), NOME: dash(d.NOME), CURSO_TITULO: dash(d.CURSO), FILIACAO: dash(d.FILIACAO),
    DATA_NASCIMENTO_EXTENSO: d.DATA_NASCIMENTO_EXTENSO?.trim() || extensoFromBr(d.DATA_NASCIMENTO) || '-',
    NATURALIDADE: dash(d.NATURALIDADE), RG: dash(d.RG), CPF: dash(d.CPF),
    DATA_CONCLUSAO_EXTENSO: d.DATA_CONCLUSAO_EXTENSO?.trim() || extensoFromBr(d.DATA_CONCLUSAO) || '-',
    CARGA_HORARIA_TOTAL: ch ? (/hora/i.test(ch) ? ch : `${ch} horas`) : '-',
    DATA_EMISSAO_EXTENSO: d.DATA_EMISSAO_EXTENSO?.trim() || extenso(emissao),
    MATRICULA: dash(d.MATRICULA), DATA_MATRICULA: dash(d.DATA_MATRICULA), DATA_CONCLUSAO: dash(d.DATA_CONCLUSAO),
    MEDIA_FINAL: empty(d.MEDIA_FINAL) ? '-' : grade(d.MEDIA_FINAL), SITUACAO: empty(d.SITUACAO) ? '-' : cap(d.SITUACAO.trim()),
    ANO_ENSINO_MEDIO: dash(d.ANO_ENSINO_MEDIO), ESCOLA_ANTERIOR: dash(d.ESCOLA_ANTERIOR),
    NUMERO_REGISTRO: dash(d.NUMERO_REGISTRO), LIVRO: dash(d.LIVRO), FOLHA: dash(d.FOLHA), DATA_REGISTRO: dash(d.DATA_REGISTRO),
    CODIGO_SISTEC: dash(d.CODIGO_SISTEC), PERFIL: dash(d.PERFIL), CBO: dash(d.CBO),
    DATA_NASCIMENTO: dash(d.DATA_NASCIMENTO), NACIONALIDADE: empty(d.NACIONALIDADE) ? '-' : cap(d.NACIONALIDADE.trim()),
    POLO: dash(d.POLO), CODIGO_VERIFICACAO: dash(d.CODIGO_VERIFICACAO),
  }
}

let templateCache: ArrayBuffer | null = null
async function loadTemplate(): Promise<ArrayBuffer> {
  if (templateCache) return templateCache
  const res = await fetch(TEMPLATE_URL)
  if (!res.ok) throw new Error('Não foi possível carregar o modelo do diploma.')
  templateCache = await res.arrayBuffer()
  return templateCache
}

const ROW_RE = /<w:tr[ >](?:(?!<w:tr[ >])[\s\S])*?\{\{DISC_N\}\}[\s\S]*?<\/w:tr>/

function fill(xml: string, vals: Record<string, string>): string {
  return xml.replace(/\{\{(\w+)\}\}/g, (_, k: string) => esc(vals[k] ?? '-'))
}

export function diplomaFileName(d: StudentData): string {
  const nome = (d.NOME ?? 'ALUNO').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
  return `DIPLOMA - ${nome}.docx`
}

export async function buildDiploma(d: StudentData, emissao = new Date()): Promise<{ blob: Blob; fileName: string }> {
  const zip = await JSZip.loadAsync(await loadTemplate())
  const vals = templateValues(d, emissao)

  const docFile = zip.file('word/document.xml')
  if (!docFile) throw new Error('Modelo inválido: document.xml não encontrado.')
  let doc = await docFile.async('string')

  // Tabela de disciplinas: repete a linha-modelo uma vez por disciplina.
  const m = ROW_RE.exec(doc)
  if (m) {
    const discs = parseDisciplines(d.DISCIPLINAS)
    const rows = (discs.length ? discs : [{ nome: '-', ch: '-', nota: '-' }]).map((x, i) =>
      m[0].replace('{{DISC_N}}', String(i + 1)).replace('{{DISC_NOME}}', esc(x.nome)).replace('{{DISC_CH}}', x.ch).replace('{{DISC_NOTA}}', x.nota))
    doc = doc.replace(m[0], rows.join(''))
  }
  zip.file('word/document.xml', fill(doc, vals))

  for (const path of Object.keys(zip.files)) {
    if (/^word\/(header|footer)\d*\.xml$/.test(path)) {
      zip.file(path, fill(await zip.file(path)!.async('string'), vals))
    }
  }
  const blob = await zip.generateAsync({
    type: 'blob', compression: 'DEFLATE',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
  return { blob, fileName: diplomaFileName(d) }
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Vários diplomas num único .zip (nomes repetidos ganham um número). */
export async function buildZip(items: { fileName: string; blob: Blob }[]): Promise<Blob> {
  const zip = new JSZip()
  const used = new Map<string, number>()
  for (const it of items) {
    const n = (used.get(it.fileName) ?? 0) + 1
    used.set(it.fileName, n)
    zip.file(n === 1 ? it.fileName : it.fileName.replace(/\.docx$/, ` (${n}).docx`), it.blob)
  }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' })
}

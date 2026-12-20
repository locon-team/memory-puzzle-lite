// Memory store: one markdown file per piece (task, file, channel...).
// Files stay readable and editable by people; the server only adds and moves lines.

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'

export const KINDS = {
  decision: '정한 것',
  correction: '고친 것',
  preference: '선호',
  fact: '사실',
  promise: '약속',
  todo: '할 일',
  note: '메모',
}
const KIND_BY_LABEL = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [v, k]))

export const ALWAYS_PIECE = '늘 지킬 것'
export const DEFAULT_PIECE = '일반'
const TRASH = '.trash.md'
const INDEX = 'INDEX.md'

export function defaultHome() {
  return process.env.MEMORY_PUZZLE_LITE_HOME || path.join(os.homedir(), '.memory-puzzle-lite')
}

const today = () => new Date().toISOString().slice(0, 10)
const hashId = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 6)

export function fileNameOf(piece) {
  const clean = String(piece || '').replace(/[\\/:*?"<>|#`\r\n\t]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 60)
  return (clean || DEFAULT_PIECE) + '.md'
}

// "- 2026-12-20 · 정한 것 · 견적서는 부가세 별도로 쓴다 `#a1b2c3`"
// Lines indented under an item are its detail. Lines without an id get one from their text.
export function parsePiece(md, fallbackName) {
  const lines = md.split(/\r?\n/)
  let name = fallbackName
  const items = []
  for (const line of lines) {
    const h = line.match(/^#\s+(.+?)\s*$/)
    if (h && !items.length && name === fallbackName) { name = h[1]; continue }
    const m = line.match(/^[-*]\s+(.*)$/)
    if (m) {
      let rest = m[1]
      let id = null
      const idm = rest.match(/\s*`#([0-9a-z]{4,12})`\s*$/)
      if (idm) { id = idm[1]; rest = rest.slice(0, idm.index) }
      const parts = rest.split(' · ')
      let date = '', kind = 'note', text = rest
      if (parts.length >= 3 && /^\d{4}-\d{2}-\d{2}$/.test(parts[0])) {
        date = parts[0]
        kind = KIND_BY_LABEL[parts[1]] || 'note'
        text = parts.slice(2).join(' · ')
      } else if (parts.length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(parts[0])) {
        date = parts[0]
        text = parts.slice(1).join(' · ')
      }
      items.push({ id: id || hashId(text), date, kind, text: text.trim(), detail: '' })
      continue
    }
    if (items.length && /^\s{2,}\S/.test(line)) {
      const last = items[items.length - 1]
      last.detail = (last.detail ? last.detail + '\n' : '') + line.trim().replace(/^>\s?/, '')
    }
  }
  return { name, items }
}

export function formatItem(it) {
  let s = `- ${it.date || today()} · ${KINDS[it.kind] || KINDS.note} · ${it.text.replace(/\r?\n/g, ' ')} \`#${it.id}\``
  if (it.detail) s += '\n' + it.detail.split(/\r?\n/).map(l => '  > ' + l).join('\n')
  return s
}

function formatPiece(name, items) {
  return `# ${name}\n\n` + items.map(formatItem).join('\n') + (items.length ? '\n' : '')
}

// Very small keyword search that copes with Korean particles ("견적서는" finds "견적서").
function tokens(s) {
  return String(s).toLowerCase().split(/[\s.,!?()[\]{}"'“”‘’:;/\\|·~`<>-]+/).filter(t => t.length >= 2)
}
function stems(t) {
  const out = [t]
  if (t.length >= 3) out.push(t.slice(0, -1))
  if (t.length >= 4) out.push(t.slice(0, -2))
  return out
}
export function score(query, hay) {
  const h = String(hay).toLowerCase()
  let s = 0
  for (const t of tokens(query)) {
    const hit = stems(t).find(x => h.includes(x))
    if (hit) s += hit.length / t.length
  }
  return s
}

const SECRET_PATTERNS = [
  [/\b(?:\d[ -]?){15,16}\b/, '카드 번호'],
  [/\b\d{6}-?[1-4]\d{6}\b/, '주민등록번호'],
  [/\b(sk|pk)-[A-Za-z0-9_-]{16,}/, 'API 키'],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/, 'GitHub 토큰'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS 키'],
  [/(password|passwd|pwd|비밀번호|비번|암호)\s*[:=]\s*\S{4,}/i, '비밀번호'],
  [/(비밀번호|비번|암호)\s*(은|는|이|가)?\s*[A-Za-z0-9!@#$%^&*_+=.-]{6,}/, '비밀번호'],
]
export function findSecret(text) {
  for (const [re, label] of SECRET_PATTERNS) if (re.test(text)) return label
  return null
}

export class Store {
  constructor(home = defaultHome()) {
    this.home = home
    fs.mkdirSync(home, { recursive: true })
  }

  pieceFiles() {
    return fs.readdirSync(this.home).filter(f => f.endsWith('.md') && f !== INDEX && f !== TRASH)
  }

  readPiece(name) {
    const file = path.join(this.home, fileNameOf(name))
    if (!fs.existsSync(file)) return null
    return { file, ...parsePiece(fs.readFileSync(file, 'utf8'), name) }
  }

  writePiece(name, items) {
    const file = path.join(this.home, fileNameOf(name))
    if (!items.length) { fs.rmSync(file, { force: true }); return }
    fs.writeFileSync(file, formatPiece(name, items), 'utf8')
  }

  allPieces() {
    return this.pieceFiles().map(f => {
      const fallback = f.slice(0, -3)
      const p = parsePiece(fs.readFileSync(path.join(this.home, f), 'utf8'), fallback)
      return { file: f, name: p.name, items: p.items }
    })
  }

  all() {
    return this.allPieces().flatMap(p => p.items.map(it => ({ ...it, piece: p.name })))
  }

  find(id) {
    for (const p of this.allPieces()) {
      const it = p.items.find(x => x.id === id)
      if (it) return { piece: p.name, item: it }
    }
    return null
  }

  add({ text, piece, kind = 'note', detail = '', always = false }) {
    text = String(text || '').trim()
    if (!text) throw new Error('text가 비었어요.')
    const secret = findSecret(text + ' ' + (detail || ''))
    if (secret) throw new Error(`${secret}처럼 보이는 값이 있어 남기지 않았어요. 비밀 값은 기억에 넣지 마세요.`)
    const name = always ? ALWAYS_PIECE : (String(piece || '').trim() || DEFAULT_PIECE)
    const cur = this.readPiece(name)
    const items = cur ? cur.items : []
    if (items.some(x => x.text === text)) return { duplicate: true, piece: name, item: items.find(x => x.text === text) }
    const similar = this.search(text, { limit: 3 }).filter(r => r.score >= 1)
    let id = hashId(text + Date.now() + Math.random())
    while (this.find(id)) id = hashId(id + Math.random())
    const item = { id, date: today(), kind: KINDS[kind] ? kind : 'note', text, detail: String(detail || '').trim() }
    items.push(item)
    this.writePiece(name, items)
    this.writeIndex()
    return { piece: name, item, similar }
  }

  update(id, { text, detail, kind }) {
    const hit = this.find(id)
    if (!hit) throw new Error(`#${id} 기억을 찾지 못했어요.`)
    const p = this.readPiece(hit.piece)
    const it = p.items.find(x => x.id === id)
    if (text !== undefined) it.text = String(text).trim()
    if (detail !== undefined) it.detail = String(detail).trim()
    if (kind && KINDS[kind]) it.kind = kind
    const secret = findSecret(it.text + ' ' + it.detail)
    if (secret) throw new Error(`${secret}처럼 보이는 값이 있어 고치지 않았어요.`)
    it.date = today()
    this.writePiece(hit.piece, p.items)
    this.writeIndex()
    return { piece: hit.piece, item: it }
  }

  move(id, toPiece) {
    const hit = this.find(id)
    if (!hit) throw new Error(`#${id} 기억을 찾지 못했어요.`)
    const from = this.readPiece(hit.piece)
    this.writePiece(hit.piece, from.items.filter(x => x.id !== id))
    const to = this.readPiece(toPiece)
    this.writePiece(toPiece, [...(to ? to.items : []), hit.item])
    this.writeIndex()
    return { from: hit.piece, to: toPiece, item: hit.item }
  }

  forget(id, { reason = '', replacedBy = '' } = {}) {
    const hit = this.find(id)
    if (!hit) throw new Error(`#${id} 기억을 찾지 못했어요.`)
    const p = this.readPiece(hit.piece)
    this.writePiece(hit.piece, p.items.filter(x => x.id !== id))
    const why = replacedBy ? `바뀜 → #${replacedBy}` : (reason || '지움')
    const note = `- ${today()} · ${hit.piece} · ${why} :: ${formatItem(hit.item).slice(2).replace(/\n/g, '\\n')}\n`
    const trash = path.join(this.home, TRASH)
    if (!fs.existsSync(trash)) fs.writeFileSync(trash, '# 지운 기억\n\n', 'utf8')
    fs.appendFileSync(trash, note, 'utf8')
    this.writeIndex()
    return hit
  }

  trash() {
    const file = path.join(this.home, TRASH)
    if (!fs.existsSync(file)) return []
    const out = []
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^- (\d{4}-\d{2}-\d{2}) · (.+?) · (.+?) :: (.*)$/)
      if (!m) continue
      const raw = m[4].replace(/\\n/g, '\n')
      const it = parsePiece('- ' + raw, m[2]).items[0]
      if (it) out.push({ removed: m[1], piece: m[2], why: m[3], item: it, line })
    }
    return out
  }

  restore(id) {
    const all = this.trash()
    const t = [...all].reverse().find(x => x.item.id === id)
    if (!t) throw new Error(`지운 기억 중에 #${id}가 없어요.`)
    const cur = this.readPiece(t.piece)
    this.writePiece(t.piece, [...(cur ? cur.items : []), t.item])
    const file = path.join(this.home, TRASH)
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
    const i = lines.lastIndexOf(t.line)
    if (i >= 0) lines.splice(i, 1)
    fs.writeFileSync(file, lines.join('\n'), 'utf8')
    this.writeIndex()
    return t
  }

  search(query, { piece, limit = 10, history = false } = {}) {
    let rows = this.all()
    if (piece) rows = rows.filter(r => r.piece === piece)
    if (history) rows = rows.concat(this.trash().map(t => ({ ...t.item, piece: t.piece, removed: t.removed, why: t.why })))
    return rows
      .map(r => ({ ...r, score: score(query, `${r.piece} ${r.text} ${r.detail}`) }))
      .filter(r => r.score > 0)
      .sort((a, b) => b.score - a.score || (b.date || '').localeCompare(a.date || ''))
      .slice(0, limit)
  }

  overview({ recent = 10 } = {}) {
    const pieces = this.allPieces().sort((a, b) => lastDate(b).localeCompare(lastDate(a)))
    const always = pieces.find(p => p.name === ALWAYS_PIECE)
    const others = pieces.filter(p => p.name !== ALWAYS_PIECE)
    const rows = this.all().filter(r => r.piece !== ALWAYS_PIECE).sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, recent)
    return { home: this.home, always: always ? always.items : [], pieces: others, recent: rows }
  }

  writeIndex() {
    const o = this.overview({ recent: 20 })
    let md = '# 기억 목차\n\n이 파일은 자동으로 다시 쓰여요. 기억은 조각 파일을 직접 고쳐도 돼요.\n\n'
    if (o.always.length) md += `## ${ALWAYS_PIECE}\n\n` + o.always.map(i => `- ${i.text}`).join('\n') + '\n\n'
    md += '## 조각\n\n' + (o.pieces.map(p => `- [${p.name}](${encodeURI(fileNameOf(p.name))}) · ${p.items.length}개 · ${lastDate(p)}`).join('\n') || '- 아직 없음') + '\n'
    fs.writeFileSync(path.join(this.home, INDEX), md, 'utf8')
  }
}

function lastDate(p) {
  return p.items.reduce((m, i) => (i.date > m ? i.date : m), '')
}

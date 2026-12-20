// MCP tools: what the AI can do with the memory folder.

import { KINDS, ALWAYS_PIECE, DEFAULT_PIECE } from './store.js'

const kindEnum = Object.keys(KINDS)

export const INSTRUCTIONS = `메모리 퍼즐 라이트: 이 PC의 md 파일에 기억을 남기고 꺼내 쓰는 도구다.
- 대화를 시작하면 recall을 빈 질문으로 한 번 불러 '늘 지킬 것'과 조각 목록을 본다. '늘 지킬 것'은 따른다.
- 기억은 업무, 파일, 채널마다 조각(piece) 하나로 나눈다. 예: '견적서', '고래축제 기획', '카톡 단톡방'. 지금 일에 맞는 조각만 read_piece로 읽어 필요한 것만 쓴다.
- 사용자가 정한 것, 고쳐 준 것, 선호, 약속·기한, 새로 알게 된 사실이 생기면 그때 바로 remember로 한 줄씩 남긴다. 한 기억에 한 가지만, 나중에 읽어도 알아듣게 주어와 맥락을 넣는다.
- 사용자가 '항상', '앞으로는 늘'이라고 한 지침은 always=true로 남긴다.
- remember가 비슷한 옛 기억을 알려 주면, 값이 바뀐 것이면 옛 것을 forget(id, replaced_by=새 id)로 지운다.
- 비밀번호, 카드 번호, API 키 같은 비밀은 남기지 않는다.
- 기억을 썼으면 답에 짧게 밝힌다(예: "지난번에 정한 대로 부가세 별도로 했어요").`

export const TOOLS = [
  {
    name: 'recall',
    description: '기억을 찾는다. query를 비우면 늘 지킬 것, 조각 목록, 최근 기억을 돌려준다. 대화를 시작할 때 먼저 빈 질문으로 부른다.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '찾을 말. 비우면 목차' },
        piece: { type: 'string', description: '이 조각 안에서만 찾기' },
        include_history: { type: 'boolean', description: '지우거나 바뀐 옛 기억도 찾기' },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
      },
    },
  },
  {
    name: 'read_piece',
    description: '조각(md 파일 하나)의 기억을 모두 읽는다. 지금 하는 일에 맞는 조각만 읽는다.',
    inputSchema: { type: 'object', properties: { piece: { type: 'string' } }, required: ['piece'] },
  },
  {
    name: 'remember',
    description: '기억 한 줄을 조각에 남긴다. 정한 것, 고친 것, 선호, 약속, 사실, 할 일이 생기면 바로 남긴다.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: '기억할 내용 한 가지. 주어와 맥락을 넣는다' },
        piece: { type: 'string', description: `넣을 조각 이름(업무, 파일, 채널 단위). 비우면 '${DEFAULT_PIECE}'` },
        kind: { type: 'string', enum: kindEnum, description: Object.entries(KINDS).map(([k, v]) => `${k} ${v}`).join(', ') },
        detail: { type: 'string', description: '이유, 적용 방법 같은 자세한 내용(여러 줄 가능)' },
        always: { type: 'boolean', description: `사용자가 늘 지키라고 한 지침이면 true. '${ALWAYS_PIECE}' 조각에 들어간다` },
      },
      required: ['text'],
    },
  },
  {
    name: 'update',
    description: '기억 하나를 고친다(내용, 자세한 내용, 종류).',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, text: { type: 'string' }, detail: { type: 'string' }, kind: { type: 'string', enum: kindEnum } },
      required: ['id'],
    },
  },
  {
    name: 'move',
    description: '기억을 다른 조각으로 옮긴다.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, piece: { type: 'string' } }, required: ['id', 'piece'] },
  },
  {
    name: 'forget',
    description: '틀렸거나 더 이상 맞지 않는 기억을 지운다. 값이 바뀐 것이면 replaced_by에 새 기억 id를 준다. 지운 기억은 restore로 되살릴 수 있다.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, reason: { type: 'string' }, replaced_by: { type: 'string' } },
      required: ['id'],
    },
  },
  {
    name: 'restore',
    description: '지운 기억을 되살린다.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
]

const line = r => `- #${r.id} [${r.piece}] ${r.date} · ${KINDS[r.kind] || ''} · ${r.text}${r.detail ? ' (자세히 있음)' : ''}${r.removed ? ` (지움 ${r.removed}: ${r.why})` : ''}`

export function callTool(store, name, a = {}) {
  switch (name) {
    case 'recall': {
      if (!a.query || !String(a.query).trim()) {
        const o = store.overview()
        let s = `기억 폴더: ${o.home}\n\n`
        s += `## ${ALWAYS_PIECE}\n` + (o.always.length ? o.always.map(i => `- #${i.id} ${i.text}`).join('\n') : '- 없음') + '\n\n'
        s += '## 조각\n' + (o.pieces.length ? o.pieces.map(p => `- ${p.name} (${p.items.length}개)`).join('\n') : '- 아직 없음. 기억이 생기면 remember로 남긴다.') + '\n\n'
        if (o.recent.length) s += '## 최근 기억\n' + o.recent.map(line).join('\n')
        return s.trim()
      }
      const rows = store.search(a.query, { piece: a.piece, limit: a.limit || 10, history: !!a.include_history })
      return rows.length ? rows.map(line).join('\n') : '찾는 기억이 없어요. 다른 말로 찾거나 조각 목록(recall 빈 질문)을 보세요.'
    }
    case 'read_piece': {
      const p = store.readPiece(a.piece)
      if (!p) return `'${a.piece}' 조각이 없어요. recall을 빈 질문으로 불러 조각 목록을 보세요.`
      return `# ${p.name} (${p.items.length}개)\n` + p.items.map(i => line({ ...i, piece: p.name }) + (i.detail ? '\n  ' + i.detail.replace(/\n/g, '\n  ') : '')).join('\n')
    }
    case 'remember': {
      const r = store.add(a)
      if (r.duplicate) return `이미 있는 기억이에요: #${r.item.id} [${r.piece}]`
      let s = `남겼어요: #${r.item.id} [${r.piece}] ${r.item.text}`
      const sim = r.similar.filter(x => x.id !== r.item.id)
      if (sim.length) s += '\n비슷한 옛 기억이 있어요. 값이 바뀐 것이면 forget(id, replaced_by="' + r.item.id + '")로 지우세요:\n' + sim.map(line).join('\n')
      return s
    }
    case 'update': {
      const r = store.update(a.id, { text: a.text, detail: a.detail, kind: a.kind })
      return `고쳤어요: #${r.item.id} [${r.piece}] ${r.item.text}`
    }
    case 'move': {
      const r = store.move(a.id, a.piece)
      return `옮겼어요: #${r.item.id} [${r.from}] → [${r.to}]`
    }
    case 'forget': {
      const r = store.forget(a.id, { reason: a.reason, replacedBy: a.replaced_by })
      return `지웠어요: #${a.id} [${r.piece}] ${r.item.text}${a.replaced_by ? ` (바뀜 → #${a.replaced_by})` : ''}. restore로 되살릴 수 있어요.`
    }
    case 'restore': {
      const r = store.restore(a.id)
      return `되살렸어요: #${a.id} [${r.piece}] ${r.item.text}`
    }
    default:
      throw new Error(`없는 도구예요: ${name}`)
  }
}

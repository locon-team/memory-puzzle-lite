import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Store, parsePiece, findSecret, score, ALWAYS_PIECE } from '../src/store.js'
import { callTool } from '../src/tools.js'

const tmp = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'mpl-')))

test('remember writes one md file per piece and recall finds it', () => {
  const s = tmp()
  const r = s.add({ text: '견적서는 부가세 별도로 쓴다', piece: '견적서', kind: 'decision' })
  assert.ok(fs.existsSync(path.join(s.home, '견적서.md')))
  const md = fs.readFileSync(path.join(s.home, '견적서.md'), 'utf8')
  assert.match(md, /^# 견적서/)
  assert.match(md, /정한 것 · 견적서는 부가세 별도로 쓴다 `#[0-9a-f]{6}`/)
  const hits = s.search('견적서에 부가세')
  assert.equal(hits[0].id, r.item.id)
  assert.ok(fs.existsSync(path.join(s.home, 'INDEX.md')))
})

test('hand-written lines without ids still parse', () => {
  const p = parsePiece('# 카톡방\n\n- 공지는 월요일 아침에 올린다\n- 2026-12-01 · 선호 · 이모티콘은 쓰지 않는다\n  > 대표님이 싫어함\n', 'x')
  assert.equal(p.name, '카톡방')
  assert.equal(p.items.length, 2)
  assert.equal(p.items[1].kind, 'preference')
  assert.equal(p.items[1].detail, '대표님이 싫어함')
  assert.match(p.items[0].id, /^[0-9a-f]{6}$/)
})

test('similar memory is reported, forget with replaced_by goes to history, restore brings it back', () => {
  const s = tmp()
  const a = s.add({ text: '고래축제 부스 단가는 30만원', piece: '고래축제', kind: 'fact' })
  const b = s.add({ text: '고래축제 부스 단가는 35만원으로 올랐다', piece: '고래축제', kind: 'fact' })
  assert.ok(b.similar.some(x => x.id === a.item.id))
  s.forget(a.item.id, { replacedBy: b.item.id })
  assert.equal(s.search('부스 단가').length, 1)
  const hist = s.search('부스 단가', { history: true })
  assert.equal(hist.length, 2)
  s.restore(a.item.id)
  assert.equal(s.search('부스 단가').length, 2)
  assert.equal(s.trash().length, 0)
})

test('always rules go to their own piece and show first in recall', () => {
  const s = tmp()
  s.add({ text: '답은 존댓말로 짧게 쓴다', always: true })
  s.add({ text: '보도자료는 금요일 오후에 보낸다', piece: '홍보' })
  const o = callTool(s, 'recall', {})
  assert.ok(o.indexOf(ALWAYS_PIECE) < o.indexOf('홍보'))
  assert.match(o, /존댓말/)
})

test('secrets are refused', () => {
  const s = tmp()
  assert.ok(findSecret('카드 1234-5678-9012-3456'))
  assert.ok(findSecret('비밀번호: hunter2!!'))
  assert.ok(findSecret('key sk-abcdefghijklmnopqrstuv'))
  assert.equal(findSecret('비밀번호는 각자 관리한다'), null)
  assert.equal(findSecret('2026-12-21 10시 특강'), null)
  assert.throws(() => s.add({ text: '관리자 비번 abc12345' }))
})

test('move and update keep the id', () => {
  const s = tmp()
  const r = s.add({ text: '현수막은 3m로', piece: '일반' })
  s.move(r.item.id, '현수막')
  assert.equal(s.find(r.item.id).piece, '현수막')
  assert.ok(!fs.existsSync(path.join(s.home, '일반.md')))
  s.update(r.item.id, { text: '현수막은 5m로' })
  assert.equal(s.find(r.item.id).item.text, '현수막은 5m로')
})

test('korean particles do not block search', () => {
  assert.ok(score('견적서는', '견적서 양식') > 0)
  assert.equal(score('드론쇼', '견적서 양식'), 0)
})

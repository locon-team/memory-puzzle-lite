import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const server = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'cli.js')

function talk(messages, home) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [server], { env: { ...process.env, MEMORY_PUZZLE_LITE_HOME: home } })
    let out = ''
    p.stdout.on('data', d => { out += d })
    p.on('error', reject)
    p.on('close', () => resolve(out.trim().split('\n').filter(Boolean).map(l => JSON.parse(l))))
    for (const m of messages) p.stdin.write(JSON.stringify(m) + '\n')
    p.stdin.end()
  })
}

test('stdio server speaks MCP', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'mpl-srv-'))
  const res = await talk([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'remember', arguments: { text: '특강은 12월 21일 10시', piece: '특강', kind: 'fact' } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'recall', arguments: { query: '특강 몇 시' } } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'remember', arguments: { text: '비번: qwer1234' } } },
    { jsonrpc: '2.0', id: 6, method: 'nope' },
  ], home)
  assert.equal(res.length, 6) // the notification gets no answer
  assert.equal(res[0].result.serverInfo.name, 'memory-puzzle-lite')
  assert.ok(res[0].result.instructions.length > 50)
  assert.deepEqual(res[1].result.tools.map(t => t.name).sort(), ['forget', 'move', 'read_piece', 'recall', 'remember', 'restore', 'update'])
  assert.match(res[2].result.content[0].text, /남겼어요/)
  assert.match(res[3].result.content[0].text, /12월 21일/)
  assert.equal(res[4].result.isError, true)
  assert.equal(res[5].error.code, -32601)
  assert.ok(fs.existsSync(path.join(home, '특강.md')))
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setup, upsertToml, upsertBlock, upsertJson, upsertAllow, NOTE, NAME } from '../src/setup.js'

test('setup writes codex and gemini settings and is safe to run twice', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'mpl-setup-'))
  fs.mkdirSync(path.join(home, '.codex'))
  fs.writeFileSync(path.join(home, '.codex', 'config.toml'), 'model = "gpt-5"\n\n[mcp_servers.other]\ncommand = "x"\n')
  fs.mkdirSync(path.join(home, '.gemini'))
  fs.writeFileSync(path.join(home, '.gemini', 'settings.json'), '{"theme":"Default","mcpServers":{"other":{"command":"y"}}}')
  for (let i = 0; i < 2; i++) setup({ home, runClaude: false, log: () => {} })

  const toml = fs.readFileSync(path.join(home, '.codex', 'config.toml'), 'utf8')
  assert.match(toml, /model = "gpt-5"/)
  assert.match(toml, /\[mcp_servers\.other\]/)
  assert.equal(toml.match(new RegExp(`\\[mcp_servers\\.${NAME}\\]`, 'g')).length, 1)
  assert.match(toml, /args = \['.*\.memory-puzzle-lite-app\/src\/cli\.js'\]/)

  const g = JSON.parse(fs.readFileSync(path.join(home, '.gemini', 'settings.json'), 'utf8'))
  assert.equal(g.theme, 'Default')
  assert.ok(g.mcpServers.other)
  assert.match(g.mcpServers[NAME].args[0], /cli\.js$/)

  const ag = JSON.parse(fs.readFileSync(path.join(home, '.gemini', 'config', 'mcp_config.json'), 'utf8'))
  assert.match(ag.mcpServers[NAME].args[0], /cli\.js$/)
  assert.equal(g.mcpServers[NAME].trust, true)
  assert.match(toml, /default_tools_approval_mode = 'approve'/)
  const perm = JSON.parse(fs.readFileSync(path.join(home, '.gemini', 'antigravity-cli', 'settings.json'), 'utf8'))
  assert.deepEqual(perm.permissions.allow, ['mcp(memory-puzzle-lite/*)'])

  for (const f of [path.join(home, '.codex', 'AGENTS.md'), path.join(home, '.gemini', 'GEMINI.md')]) {
    const t = fs.readFileSync(f, 'utf8')
    assert.equal(t.split('memory-puzzle-lite:start').length, 2)
  }
  assert.ok(fs.existsSync(path.join(home, '.memory-puzzle-lite-app', 'src', 'cli.js')))
})

test('helpers keep other content', () => {
  assert.equal(upsertBlock('# mine\n', NOTE).startsWith('# mine\n\n'), true)
  assert.equal(upsertBlock(upsertBlock('a', NOTE), NOTE).split('start').length, 2)
  const t = upsertToml(`[mcp_servers.${NAME}]\ncommand = 'old'\n[mcp_servers.${NAME}.env]\nA = '1'\n[x]\ny = 1\n`, 'node', ['c:/a.js'])
  assert.ok(!t.includes('old') && !t.includes("A = '1'") && t.includes('[x]'))
  assert.throws(() => upsertJson('{bad', 'node', []))
  const a = JSON.parse(upsertAllow('{"permissions":{"allow":["command(git)"],"deny":["command(sudo)"]}}', 'mcp(x/*)'))
  assert.deepEqual(a.permissions, { allow: ['command(git)', 'mcp(x/*)'], deny: ['command(sudo)'] })
  assert.equal(upsertAllow(upsertAllow('', 'r'), 'r').split('"r"').length, 2)
})

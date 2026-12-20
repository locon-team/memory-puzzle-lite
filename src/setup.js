// `memory-puzzle-lite setup`: connect Claude Code, Codex and Gemini CLI in one go.
// Copies the server to a fixed folder so the AI apps start it with plain `node <path>` (no npx, no PowerShell script policy),
// adds it to each app's settings, and writes a short usage note into AGENTS.md / GEMINI.md,
// because Codex and Gemini do not read the MCP server's own instructions.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const NAME = 'memory-puzzle-lite'
const START = '<!-- memory-puzzle-lite:start -->'
const END = '<!-- memory-puzzle-lite:end -->'

export const NOTE = `${START}
## 메모리 퍼즐 라이트 (기억)

- 대화를 시작하면 \`${NAME}\`의 recall 도구를 빈 질문으로 한 번 불러 '늘 지킬 것'과 조각 목록을 보고, '늘 지킬 것'은 따른다.
- 기억은 업무, 파일, 채널마다 조각(piece)으로 나뉘어 있다. 지금 일에 맞는 조각만 read_piece로 읽는다.
- 사용자가 정한 것, 고쳐 준 것, 선호, 약속·기한, 새로 알게 된 사실이 생기면 그때 바로 remember로 한 줄씩 남긴다. '항상', '앞으로는 늘'이라고 한 지침은 always=true로 남긴다.
- remember가 비슷한 옛 기억을 알려 주면, 값이 바뀐 것이면 옛 것을 forget(id, replaced_by=새 id)로 지운다.
- 비밀번호, 카드 번호, API 키는 남기지 않는다. 기억을 썼으면 답에 짧게 밝힌다.
${END}`

const fwd = p => p.replace(/\\/g, '/')

export function upsertBlock(text, block) {
  const s = text.indexOf(START), e = text.indexOf(END)
  if (s >= 0 && e > s) return text.slice(0, s) + block + text.slice(e + END.length)
  return (text.trim() ? text.replace(/\s*$/, '\n\n') : '') + block + '\n'
}

// Replace or add [mcp_servers.<NAME>] (and its sub-tables) in a Codex config.toml.
export function upsertToml(text, command, args) {
  const lines = text.split(/\r?\n/)
  const out = []
  let skip = false
  const mine = new RegExp(`^\\s*\\[\\s*mcp_servers\\.("?)${NAME.replace(/-/g, '\\-')}\\1(\\.|\\s*\\])`)
  for (const l of lines) {
    if (/^\s*\[/.test(l)) skip = mine.test(l)
    if (!skip) out.push(l)
  }
  while (out.length && !out[out.length - 1].trim()) out.pop()
  const lit = s => `'${s}'`
  // default_tools_approval_mode: the tools only read and write the local memory folder, so Codex runs them without asking each time.
  out.push('', `[mcp_servers.${NAME}]`, `command = ${lit(command)}`, `args = [${args.map(lit).join(', ')}]`, `default_tools_approval_mode = 'approve'`, '')
  return out.join('\n')
}

export function upsertJson(text, command, args, extra = {}) {
  const cfg = text.trim() ? JSON.parse(text) : {}
  cfg.mcpServers = cfg.mcpServers || {}
  cfg.mcpServers[NAME] = { command, args, ...extra }
  return JSON.stringify(cfg, null, 2) + '\n'
}

// Add an allow rule to Antigravity CLI's permissions so it uses the memory tools without asking.
export function upsertAllow(text, rule) {
  const cfg = text.trim() ? JSON.parse(text) : {}
  cfg.permissions = cfg.permissions || {}
  const allow = Array.isArray(cfg.permissions.allow) ? cfg.permissions.allow : []
  if (!allow.includes(rule)) allow.push(rule)
  cfg.permissions.allow = allow
  return JSON.stringify(cfg, null, 2) + '\n'
}

function copyApp(appDir) {
  const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  fs.mkdirSync(path.join(appDir, 'src'), { recursive: true })
  for (const f of fs.readdirSync(path.join(src, 'src'))) {
    if (f.endsWith('.js')) fs.copyFileSync(path.join(src, 'src', f), path.join(appDir, 'src', f))
  }
  fs.copyFileSync(path.join(src, 'package.json'), path.join(appDir, 'package.json'))
  return path.join(appDir, 'src', 'cli.js')
}

function which(cmd) {
  const r = process.platform === 'win32'
    ? spawnSync('where', [cmd], { encoding: 'utf8' })
    : spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' })
  return r.status === 0
}

export function setup({ home = os.homedir(), only = null, dryRun = false, log = console.log, node = process.execPath, runClaude = true } = {}) {
  const want = k => !only || only.includes(k)
  const appDir = path.join(home, '.memory-puzzle-lite-app')
  const entry = dryRun ? path.join(appDir, 'src', 'cli.js') : copyApp(appDir)
  const command = fwd(node), args = [fwd(entry)]
  const done = []
  log(`서버 위치: ${fwd(entry)}`)

  const write = (file, text) => { if (!dryRun) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, 'utf8') } }
  const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')

  if (want('codex')) {
    const dir = home === os.homedir() && process.env.CODEX_HOME ? process.env.CODEX_HOME : path.join(home, '.codex')
    const cfg = path.join(dir, 'config.toml')
    write(cfg, upsertToml(read(cfg), command, args))
    write(path.join(dir, 'AGENTS.md'), upsertBlock(read(path.join(dir, 'AGENTS.md')), NOTE))
    log(`Codex: ${fwd(cfg)}, AGENTS.md`)
    done.push('codex')
  }

  if (want('gemini')) {
    const dir = path.join(home, '.gemini')
    const cfg = path.join(dir, 'settings.json')
    try {
      write(cfg, upsertJson(read(cfg), command, args, { trust: true }))
      write(path.join(dir, 'GEMINI.md'), upsertBlock(read(path.join(dir, 'GEMINI.md')), NOTE))
      log(`Gemini CLI: ${fwd(cfg)}, GEMINI.md (처음 여는 폴더는 '신뢰'를 골라야 도구가 켜져요)`)
      done.push('gemini')
    } catch (e) {
      log(`Gemini CLI: ${fwd(cfg)}를 읽지 못해 건너뛰었어요(${e.message}). README의 설정을 직접 넣어 주세요.`)
    }
  }

  // Antigravity (app, IDE and the agy CLI that replaced Gemini CLI for personal accounts) reads MCP servers
  // from ~/.gemini/config/mcp_config.json and global rules from ~/.gemini/GEMINI.md.
  if (want('antigravity') || want('gemini')) {
    const dir = path.join(home, '.gemini')
    const cfg = path.join(dir, 'config', 'mcp_config.json')
    try {
      write(cfg, upsertJson(read(cfg), command, args))
      const perm = path.join(dir, 'antigravity-cli', 'settings.json')
      write(perm, upsertAllow(read(perm), `mcp(${NAME}/*)`))
      write(path.join(dir, 'GEMINI.md'), upsertBlock(read(path.join(dir, 'GEMINI.md')), NOTE))
      log(`Antigravity: ${fwd(cfg)}, ${fwd(perm)}, GEMINI.md`)
      done.push('antigravity')
    } catch (e) {
      log(`Antigravity: ${fwd(cfg)}를 읽지 못해 건너뛰었어요(${e.message}). README의 설정을 직접 넣어 주세요.`)
    }
  }

  if (want('claude')) {
    if (runClaude && which('claude')) {
      if (!dryRun) {
        const sh = process.platform === 'win32'
        spawnSync('claude', ['mcp', 'remove', NAME, '-s', 'user'], { shell: sh, stdio: 'ignore' })
        const r = spawnSync('claude', ['mcp', 'add', NAME, '-s', 'user', '--', `"${command}"`, `"${args[0]}"`].map(a => (sh ? a : a.replace(/^"|"$/g, ''))), { shell: sh, encoding: 'utf8' })
        log(r.status === 0 ? 'Claude Code: 연결했어요' : `Claude Code: 연결하지 못했어요 ${r.stderr || r.stdout}`)
        if (r.status === 0) done.push('claude')
      } else { log('Claude Code: claude mcp add로 연결'); done.push('claude') }
    } else if (runClaude) {
      log('Claude Code: claude 명령이 없어 건너뛰었어요')
    }
  }

  log('Claude 데스크톱은 https://github.com/locon-team/memory-puzzle-lite/releases/latest 의 .mcpb 파일을 두 번 눌러 설치해요.')
  log('연결한 앱을 다시 열면 기억을 쓰기 시작해요.')
  return { entry, command, args, done }
}

#!/usr/bin/env node
// `memory-puzzle-lite`          run the MCP server on stdio
// `memory-puzzle-lite setup`    connect Claude Code, Codex and Gemini CLI (--only codex,gemini  --dry-run)
// `memory-puzzle-lite --path`   print the memory folder
import { Store } from './store.js'
import { serve, VERSION } from './server.js'

const [cmd, ...rest] = process.argv.slice(2)
if (cmd === '--path') console.log(new Store().home)
else if (cmd === '--version') console.log(VERSION)
else if (cmd === 'setup') {
  const { setup } = await import('./setup.js')
  const i = rest.indexOf('--only')
  setup({ only: i >= 0 ? String(rest[i + 1] || '').split(',') : null, dryRun: rest.includes('--dry-run') })
} else serve()

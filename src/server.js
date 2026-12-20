// MCP server over stdio (newline-delimited JSON-RPC 2.0). No dependencies.

import readline from 'node:readline'
import { Store } from './store.js'
import { TOOLS, INSTRUCTIONS, callTool } from './tools.js'

export const VERSION = '0.2.0'
const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05']

export function handle(store, msg) {
  const { id, method, params = {} } = msg
  const ok = result => ({ jsonrpc: '2.0', id, result })
  const err = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } })
  switch (method) {
    case 'initialize':
      return ok({
        protocolVersion: SUPPORTED.includes(params.protocolVersion) ? params.protocolVersion : SUPPORTED[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'memory-puzzle-lite', version: VERSION },
        instructions: INSTRUCTIONS,
      })
    case 'ping':
      return ok({})
    case 'tools/list':
      return ok({ tools: TOOLS })
    case 'tools/call':
      try {
        const text = callTool(store, params.name, params.arguments || {})
        return ok({ content: [{ type: 'text', text }] })
      } catch (e) {
        return ok({ content: [{ type: 'text', text: e.message }], isError: true })
      }
    case 'resources/list':
      return ok({ resources: [] })
    case 'prompts/list':
      return ok({ prompts: [] })
    default:
      if (id === undefined || id === null) return null // notification
      return err(-32601, `Method not found: ${method}`)
  }
}

export function serve(store = new Store(), input = process.stdin, output = process.stdout) {
  const rl = readline.createInterface({ input })
  rl.on('line', line => {
    if (!line.trim()) return
    let msg
    try { msg = JSON.parse(line) } catch {
      output.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n')
      return
    }
    const res = handle(store, msg)
    if (res) output.write(JSON.stringify(res) + '\n')
  })
  return rl
}

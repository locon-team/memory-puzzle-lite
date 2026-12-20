#!/usr/bin/env node
// Entry point: `memory-puzzle-lite` runs the MCP server on stdio, `--path` prints the memory folder.
import { Store } from './store.js'
import { serve, VERSION } from './server.js'

const arg = process.argv[2]
if (arg === '--path') console.log(new Store().home)
else if (arg === '--version') console.log(VERSION)
else serve()

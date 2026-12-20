// Packs the Claude Desktop extension: node scripts/build-mcpb.mjs -> dist/memory-puzzle-lite.mcpb
// An .mcpb file is a zip of manifest.json, icon.png and the server code. No dependencies.

import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'))
if (manifest.version !== pkg.version) throw new Error(`manifest.json version ${manifest.version} != package.json ${pkg.version}`)

const entries = ['manifest.json', 'icon.png', 'LICENSE.md', 'package.json',
  ...fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.js')).map(f => `src/${f}`)]

const table = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const parts = []
const dir = []
let offset = 0
for (const name of entries) {
  const data = fs.readFileSync(path.join(root, name))
  const comp = zlib.deflateRawSync(data, { level: 9 })
  const nameBuf = Buffer.from(name, 'utf8')
  const crc = crc32(data)
  const head = Buffer.alloc(30)
  head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6); head.writeUInt16LE(8, 8)
  head.writeUInt32LE(0, 10); head.writeUInt32LE(crc, 14); head.writeUInt32LE(comp.length, 18); head.writeUInt32LE(data.length, 22)
  head.writeUInt16LE(nameBuf.length, 26); head.writeUInt16LE(0, 28)
  parts.push(head, nameBuf, comp)
  const cen = Buffer.alloc(46)
  cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(8, 10)
  cen.writeUInt32LE(0, 12); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(data.length, 24)
  cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42)
  dir.push(cen, nameBuf)
  offset += head.length + nameBuf.length + comp.length
}
const dirBuf = Buffer.concat(dir)
const end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10)
end.writeUInt32LE(dirBuf.length, 12); end.writeUInt32LE(offset, 16)

fs.mkdirSync(path.join(root, 'dist'), { recursive: true })
const out = path.join(root, 'dist', 'memory-puzzle-lite.mcpb')
fs.writeFileSync(out, Buffer.concat([...parts, dirBuf, end]))
console.log(`${out} (${entries.length} files)`)

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { builtinModules } from 'node:module'

const names = new Set(builtinModules.flatMap(name => [name, `node:${name}`]))
const directory = path.resolve(process.argv[2] ?? 'dist/assets')
const pattern = /(?:require\(\s*|from\s*|import\s*\(\s*|import\s+)["']((?:node:)?[a-z0-9_./-]+)["']/g
const failures = []
for (const file of readdirSync(directory).filter(name => name.endsWith('.js'))) {
  const source = readFileSync(path.join(directory, file), 'utf8')
  for (const match of source.matchAll(pattern)) {
    if (names.has(match[1])) failures.push(`${file}: ${match[1]}`)
  }
}
if (failures.length > 0) {
  console.error(failures.join('\n'))
  throw new Error('The renderer bundle requires a Node builtin')
}
console.log(JSON.stringify({ rendererBuiltins: 'absent', directory }))

// Japanese / English consistency check. Usage:
//   node check_text.mjs I18N.js --text dictionary.js ... --code page.html app.js ... --swift Strings.swift main.swift ...
// --text: classic scripts that call I18N.add.  --code: files that must not contain Japanese outside comments.
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const japanese = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff60]/
const problems = [], groups = {i18n: []}
let group = 'i18n'
for (const arg of process.argv.slice(2)) arg.startsWith('--') ? groups[group = arg.slice(2)] = [] : groups[group].push(arg)
const read = file => readFileSync(file, 'utf8')
const holes = text => [...new Set(text.match(/\{\w+\}/g) || [])].sort().join()
function pair(where, ja, en) {
  if (typeof ja !== 'string' || typeof en !== 'string' || !ja.trim() || !en.trim()) return problems.push(where + ': both languages are required')
  if (holes(ja) !== holes(en)) problems.push(`${where}: placeholders differ (${holes(ja)} / ${holes(en)})`)
  if (japanese.test(en.replace(/日本語/g, ''))) problems.push(where + ': Japanese characters in the English text')
}

const box = vm.createContext({console})
for (const file of [...groups.i18n, ...groups.text || []]) vm.runInContext(read(file), box, {filename: file})
const keys = vm.runInContext('I18N.entries', box)
for (const [key, value] of keys) value.length === 2 ? pair(key, ...value) : problems.push(key + ': expected [Japanese, English]')

// Keep strings: only comments are removed, so a forgotten label is reported.
const comments = text => text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, s => s.replace(/[^\n]/g, '')).replace(/(^|[\s;{}(),])\/\/.*$/gm, '$1')
function scan(file, has, call) {
  // <noscript> cannot be switched by a script, so it holds both languages.
  const text = comments(read(file).replace(/<noscript>.*?<\/noscript>/g, ''))
  text.split('\n').forEach((line, n) => { if (japanese.test(line.replace(/日本語/g, ''))) problems.push(`${file}:${n + 1}: untranslated ${line.trim().slice(0, 70)}`) })
  for (const [, key] of text.matchAll(call)) if (!has(key)) problems.push(`${file}: unknown text key ${key}`)
  for (const [, list] of text.matchAll(/data-i18n(?:-attr)?="([^"]+)"/g))
    for (const part of list.split(' ')) { const key = part.slice(part.indexOf(':') + 1); if (!has(key)) problems.push(`${file}: unknown text key ${key}`) }
}
for (const file of groups.code || []) scan(file, key => keys.has(key), /(?<![\w.])(?:I18N\.t|tr|t|T|new Problem)\(['"]([^'"\\]+)['"]\s*[,)]/g)
let native = 0
if (groups.swift) {
  const [table, ...sources] = groups.swift, found = new Set(), unquote = s => JSON.parse('"' + s + '"')
  for (const [, key, ja, en] of read(table).matchAll(/"([\w.]+)":\s*\("((?:[^"\\]|\\.)*)",\s*"((?:[^"\\]|\\.)*)"\)/g)) {
    if (found.has(key)) problems.push(`${table}: duplicate ${key}`)
    found.add(key)
    pair(table + ' ' + key, unquote(ja), unquote(en))
  }
  native = found.size
  const rows = (read(table).match(/^\s*"[\w.]+":/gm) || []).length
  if (rows !== native) problems.push(`${table}: ${rows} rows but ${native} pairs`)
  for (const file of sources) scan(file, key => found.has(key), /\btr\("([^"\\]+)"/g)
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1) }
console.log(`Text OK: ${keys.size} page keys, ${native} menu keys, both languages`)

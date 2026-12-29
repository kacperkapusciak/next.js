// Writes the results table in MIGRATION.md from sandbox runs, later runs winning.
// Usage: node e2b/report.mjs [--baseline <run dir>]... <run dir>...
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'

const suite = path.resolve(import.meta.dirname, '..')
const { values, positionals: runs } = parseArgs({
  allowPositionals: true,
  options: { baseline: { type: 'string', multiple: true, default: [] } },
})

const load = (dirs) =>
  dirs.flatMap((dir) => JSON.parse(readFileSync(path.join(dir, 'results.json'), 'utf8')))
const latest = new Map()
for (const r of load(runs)) latest.set(`${r.file}|${r.mode}|${r.webpack}`, r)
const old = new Map()
for (const r of load(values.baseline)) old.set(`${r.source}|${r.mode}`, r)

const outcome = (r) =>
  r.infrastructure ? 'not completed' : r.passed ? '3/3' : r.skipped ? 'skipped' : 'fails'
const rows = globSync('tests/**/*.e2e.ts', { cwd: suite })
  .sort()
  .map((file) => {
    const source = readFileSync(path.join(suite, file), 'utf8').match(/^\/\/ Ported from (\S+)/)[1]
    const results = [...latest.values()]
      .filter((r) => r.file === file)
      .sort((a, b) => `${b.mode}${a.webpack}`.localeCompare(`${a.mode}${b.webpack}`))
    const status =
      results.length === 0 || results.some((r) => r.infrastructure)
        ? 'unproven'
        : results.some((r) => !r.passed && !r.skipped)
          ? 'failing'
          : results.some((r) => r.passed)
            ? 'proven'
            : 'skipped'
    const ported = results.map((r) => `${r.mode}${r.webpack ? ' webpack' : ''} ${outcome(r)}`)
    const original = ['start', 'dev'].flatMap((mode) => {
      const r = old.get(`${source}|${mode}`)
      return r
        ? [`${mode} ${r.infrastructure ? 'not completed' : r.passed ? 'passes' : 'fails'}`]
        : []
    })
    return { file, source, status, ported: ported.join(', '), original: original.join(', ') }
  })

const count = (status) => rows.filter((r) => r.status === status).length
const table = [
  `${rows.length} files: ${['proven', 'failing', 'skipped', 'unproven'].map((s) => `${count(s)} ${s}`).join(', ')}.`,
  '',
  '| Source | Status | e2e, in E2B | Jest, in E2B |',
  '| --- | --- | --- | --- |',
  ...rows.map((r) => `| ${r.source} | ${r.status} | ${r.ported} | ${r.original} |`),
].join('\n')

const target = path.join(suite, 'MIGRATION.md')
const [start, end] = ['<!-- results:start -->', '<!-- results:end -->']
const text = readFileSync(target, 'utf8')
const from = text.indexOf(start)
const to = text.indexOf(end)
if (from < 0 || to < from) throw new Error(`MIGRATION.md needs ${start} and ${end}`)
writeFileSync(target, `${text.slice(0, from + start.length)}\n${table}\n${text.slice(to)}`)
console.log(table.split('\n')[0])
for (const r of rows) {
  if (r.status === 'failing' || r.status === 'unproven') {
    console.log(`${r.status} ${r.file}: ${r.ported} (Jest: ${r.original})`)
  }
}

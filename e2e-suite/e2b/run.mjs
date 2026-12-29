// Proves ported files in parallel E2B sandboxes, one file at a time per sandbox.
// Usage: E2B_API_KEY=... node e2b/run.mjs --template <name> [--sandboxes 95]
//        [--mode start|dev|all] [--repeat 3] [--old] <file.e2e.ts>...
// `--old` also runs the source Jest test on the same build.
// `--fresh` starts a new app for every repeat, for fixtures that change state
// once per server.
// `--webpack` tests with webpack instead of Turbopack.
// A `// Sandbox: fresh webpack` line in a file asks for either one: `fresh` as
// above, `webpack` for a second run with webpack beside the Turbopack one.
// `--baseline` takes source Jest tests instead and runs only those, in each mode
// their folder supports.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { Sandbox } from 'e2b'

const suite = path.resolve(import.meta.dirname, '..')
const { values, positionals: files } = parseArgs({
  allowPositionals: true,
  options: {
    template: { type: 'string' },
    sandboxes: { type: 'string', default: '95' },
    mode: { type: 'string', default: 'start' },
    repeat: { type: 'string', default: '3' },
    old: { type: 'boolean', default: false },
    baseline: { type: 'boolean', default: false },
    fresh: { type: 'boolean', default: false },
    webpack: { type: 'boolean', default: false },
  },
})
if (!values.template || files.length === 0) throw new Error('need --template and at least one file')
if (!['start', 'dev', 'all'].includes(values.mode)) throw new Error('--mode is start, dev or all')

const quote = (value) => `'${value.replaceAll("'", `'\\''`)}'`
const sourceOf = (file) => {
  const match = readFileSync(path.join(suite, file), 'utf8').match(/^\/\/ Ported from (\S+)/)
  if (!match) throw new Error(`${file} does not name its source test`)
  return match[1]
}

const modesOf = (source) =>
  source.startsWith('test/development/')
    ? ['dev']
    : source.startsWith('test/production/')
      ? ['start']
      : ['start', 'dev']
const queue = values.baseline
  ? files.flatMap((source) =>
      modesOf(source).map((mode) => ({ file: source, source, mode, infraFailures: 0 }))
    )
  : files.flatMap((file) => {
      const source = sourceOf(file)
      const modes = values.mode === 'all' ? modesOf(source) : [values.mode]
      const [, marks = ''] =
        readFileSync(path.join(suite, file), 'utf8').match(/^\/\/ Sandbox: (.*)$/m) ?? []
      const fresh = values.fresh || marks.includes('fresh')
      const bundlers =
        marks.includes('webpack') && !values.webpack ? [false, true] : [values.webpack]
      return modes.flatMap((mode) =>
        bundlers.map((webpack) => ({ file, source, mode, fresh, webpack, infraFailures: 0 }))
      )
    })
const total = queue.length
const archive = execFileSync(
  'tar',
  ['-cz', '--exclude=node_modules', '--exclude=.e2e', '--exclude=e2b', '.'],
  { cwd: suite, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, COPYFILE_DISABLE: '1' } }
)
const runDir = path.join(
  suite,
  '.e2e/sandboxes',
  `${Date.now()}-${process.pid}-${values.baseline ? 'baseline' : values.mode}${values.webpack ? '-webpack' : ''}`
)
mkdirSync(runDir, { recursive: true })

const portedCommand = ({ file, fresh }) => {
  const run = `npx e2e run ${quote(file)} --retries 0 --workers 1`
  const repeat = Number(values.repeat)
  return fresh ? Array(repeat).fill(run).join(' && ') : `${run} --repeat-each ${repeat}`
}

const env = {
  HEADLESS: 'true',
  E2E_TELEMETRY_DISABLED: '1',
}
const results = []

async function exec(sandbox, { mode, webpack }, command, timeoutMs) {
  try {
    const { exitCode, stdout, stderr } = await sandbox.commands.run(command, {
      envs: {
        ...env,
        NEXT_TEST_MODE: mode,
        [webpack ? 'IS_WEBPACK_TEST' : 'IS_TURBOPACK_TEST']: '1',
      },
      timeoutMs,
    })
    return { exitCode, output: stdout + stderr }
  } catch (error) {
    // The SDK throws on a non-zero exit. Anything without a code is infrastructure.
    if (typeof error.exitCode !== 'number') throw error
    return { exitCode: error.exitCode, output: `${error.stdout}${error.stderr}` }
  }
}

async function openSandbox() {
  const sandbox = await Sandbox.create(values.template, { timeoutMs: 60 * 60 * 1000 })
  try {
    await sandbox.files.write(
      '/tmp/suite.tgz',
      archive.buffer.slice(archive.byteOffset, archive.byteOffset + archive.byteLength)
    )
    await sandbox.commands.run('tar -xzf /tmp/suite.tgz -C /repo/e2e-suite')
    return sandbox
  } catch (error) {
    await sandbox.kill()
    throw error
  }
}

async function worker(_, index) {
  let sandbox
  // Stay under the sandbox creation rate limit.
  await setTimeout(index * 300)
  try {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const started = Date.now()
      try {
        sandbox ??= await openSandbox()
        const ported = values.baseline
          ? undefined
          : await exec(sandbox, job, `cd /repo/e2e-suite && ${portedCommand(job)}`, 15 * 60 * 1000)
        const old =
          values.old || values.baseline
            ? await exec(
                sandbox,
                job,
                `cd /repo && pnpm exec jest --runInBand --runTestsByPath ${quote(job.source)}`,
                10 * 60 * 1000
              )
            : undefined
        const name = `${job.file.replaceAll('/', '__')}.${job.mode}${job.webpack ? '.webpack' : ''}`
        if (ported) writeFileSync(path.join(runDir, `${name}.new.log`), ported.output)
        if (old) writeFileSync(path.join(runDir, `${name}.old.log`), old.output)
        results.push({
          file: job.file,
          source: job.source,
          mode: job.mode,
          webpack: Boolean(job.webpack),
          passed: (ported ?? old).exitCode === 0,
          // Every test is skipped in this mode, which proves nothing about the port.
          skipped:
            ported !== undefined && ported.exitCode !== 0 && ported.output.includes('NO_TESTS'),
          oldPassed: old && old.exitCode === 0,
          seconds: Math.round((Date.now() - started) / 1000),
        })
      } catch (error) {
        await sandbox?.kill().catch(() => {})
        sandbox = undefined
        job.infraFailures += 1
        if (job.infraFailures < 3) queue.push(job)
        else
          results.push({
            file: job.file,
            source: job.source,
            mode: job.mode,
            webpack: Boolean(job.webpack),
            infrastructure: String(error),
          })
      }
      writeFileSync(path.join(runDir, 'results.json'), JSON.stringify(results, null, 2))
    }
  } finally {
    await sandbox?.kill().catch(() => {})
  }
}

await Promise.all(Array.from({ length: Math.min(Number(values.sandboxes), total) }, worker))

const label = (r) => `${r.mode}${r.webpack ? ' webpack' : ''} ${r.file}`
const count = (test) => results.filter(test).length
console.log(`passed ${count((r) => r.passed)} of ${total} runs`)
if (values.old) console.log(`old suite passed ${count((r) => r.oldPassed)} of ${total}`)
for (const r of results.filter((r) => r.skipped)) console.log(`SKIPPED ${label(r)}`)
for (const r of results.filter((r) => !r.passed && !r.skipped)) {
  console.log(
    `${r.infrastructure ? 'INFRA' : 'FAIL'} ${label(r)}${r.oldPassed === false ? ' (old fails too)' : ''}`
  )
}
console.log(runDir)
process.exitCode = results.every((r) => r.passed || r.skipped) ? 0 : 1

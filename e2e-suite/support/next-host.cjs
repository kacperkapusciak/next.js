// Runs the repo's own `nextTestSetup` outside Jest and serves the resulting
// Next.js instance to an e2e fixture over Node IPC.
//
// usage: node next-host.cjs <source .test.ts path>, then send { type: 'setup', options }
const path = require('node:path')
const Module = require('node:module')

const { repo, requireThrough, setup: setupRequire } = require('./repo-require.cjs')

const sourceTest = path.resolve(repo, process.argv[2])

const hooks = { beforeAll: [], afterAll: [] }
global.jest = { setTimeout() {} }
// `next-test-utils` registers matchers on Jest's `expect` when it loads.
global.expect = requireThrough('jest', '@jest/core', 'jest-config', 'jest-circus', '@jest/expect', 'expect').expect
global.beforeAll = (fn) => hooks.beforeAll.push(fn)
global.afterAll = (fn) => hooks.afterAll.push(fn)

let next
let flags

const describeError = (error) => ({
  message: String(error?.message ?? error),
  stack: error?.stack,
})

async function setup(options) {
  await setupRequire()

  // `e2e-utils` finds the test file, and from it the mode, by walking
  // `module.parent`, so it has to be required from the source test's path.
  const parent = new Module(sourceTest, null)
  parent.filename = sourceTest
  parent.paths = Module._nodeModulePaths(path.dirname(sourceTest))
  const { nextTestSetup, FileRef } = parent.require('e2e-utils')

  // `fileRef()` in next-app.ts sends paths relative to the source test.
  const revive = (value) => {
    if (Array.isArray(value)) return value.map(revive)
    if (value === null || typeof value !== 'object') return value
    if (typeof value.$fileRef === 'string') {
      return new FileRef(path.resolve(path.dirname(sourceTest), value.$fileRef))
    }
    if (typeof value.$regExp === 'string') return new RegExp(value.$regExp, value.flags)
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, revive(item)]))
  }

  const result = nextTestSetup({ files: path.dirname(sourceTest), ...revive(options) })
  next = result.next
  for (const hook of hooks.beforeAll) await hook()

  flags = {
    isNextDev: result.isNextDev,
    isNextStart: result.isNextStart,
    isTurbopack: result.isTurbopack,
  }
  setInterval(pushOutput, 20).unref()
}

// Streams new CLI output, so the test process can read it without asking.
let sentOutput = 0
function pushOutput() {
  // The instance is a proxy that throws until setup has finished.
  if (!flags) return
  const output = next.cliOutput
  if (output.length === sentOutput || !process.connected) return
  // `clean()` and a new instance start the output over.
  const reset = output.length < sentOutput
  process.send({ output: reset ? output : output.slice(sentOutput), reset })
  sentOutput = output.length
}

// `next.start()` can move the app to another port, so every reply carries this.
const currentState = () => flags && { ...flags, url: next.url, testDir: next.testDir, distDir: next.distDir }

// Function arguments run in the test process: calling one asks it for the result.
const callbacks = new Map()
const waiting = new Map()
let nextCallbackCall = 0

function reviveArgument(value) {
  if (typeof value?.$callback !== 'number') return value
  const id = value.$callback
  if (!callbacks.has(id)) {
    callbacks.set(id, (...args) =>
      new Promise((resolve, reject) => {
        const call = nextCallbackCall++
        waiting.set(call, { resolve, reject })
        process.send({ callback: id, call, args })
      })
    )
  }
  return callbacks.get(id)
}

async function teardown() {
  for (const hook of hooks.afterAll.reverse()) await hook()
}

async function handle({ type, options, method, args }) {
  if (type === 'setup') return setup(options)
  if (type === 'teardown') return teardown()
  if (type === 'get') return next[method]
  if (type === 'call') {
    const value = await next[method](...args.map(reviveArgument))
    return value === next ? undefined : value
  }
  throw new Error(`unknown request: ${type}`)
}

process.on('message', async (request) => {
  if (request.type === 'callback') {
    const { resolve, reject } = waiting.get(request.call)
    waiting.delete(request.call)
    if (request.error) reject(Object.assign(new Error(request.error.message), request.error))
    else resolve(request.value)
    return
  }
  try {
    const value = await handle(request)
    pushOutput()
    process.send({ id: request.id, value, state: currentState() })
  } catch (error) {
    pushOutput()
    process.send({ id: request.id, error: describeError(error), state: currentState() })
  }
  if (request.type === 'teardown') process.disconnect()
})

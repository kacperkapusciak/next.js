// Loads the repo's CommonJS-style TypeScript test helpers outside Jest.
const Module = require('node:module')
const path = require('node:path')
const { fileURLToPath } = require('node:url')

const repo = path.resolve(__dirname, '../..')
process.env.NODE_PATH = path.join(repo, 'test/lib')
Module._initPaths()

const { transformSync } = require(path.join(repo, 'packages/next/dist/build/swc'))
const { installBindings } = require(
  path.join(repo, 'packages/next/dist/build/swc/install-bindings')
)

const testLib = path.join(repo, 'test') + path.sep

const compile = (filename) =>
  transformSync(require('node:fs').readFileSync(filename, 'utf8'), {
    filename,
    sourceMaps: 'inline',
    module: { type: 'commonjs' },
    jsc: {
      target: 'es2022',
      parser: { syntax: 'typescript', tsx: filename.endsWith('.tsx') },
    },
  }).code

const requireFromRepo = Module.createRequire(path.join(repo, 'package.json'))

/** Resolves a package through the packages that depend on it, as pnpm needs. */
const requireThrough = (...names) => {
  const last = names.pop()
  return names.reduce((from, name) => Module.createRequire(from.resolve(name)), requireFromRepo)(last)
}

let ready

/** After this, `require` compiles the repo's TypeScript to CommonJS, as Jest does. */
const setup = () => (ready ??= register())

async function register() {
  await installBindings()
  // Registering the extensions lets `require` resolve paths without them.
  for (const extension of ['.ts', '.tsx']) {
    require.extensions[extension] = (module, filename) => module._compile(compile(filename), filename)
  }
  // The e2e loader treats these files as ES modules, which their imports of
  // CommonJS packages do not survive. A hook registered later runs first.
  Module.registerHooks({
    load(url, context, nextLoad) {
      if (!url.startsWith('file:') || !/\.tsx?$/.test(url)) return nextLoad(url, context)
      const filename = fileURLToPath(url)
      if (!filename.startsWith(testLib)) return nextLoad(url, context)
      return { format: 'commonjs', source: compile(filename), shortCircuit: true }
    },
  })
}

module.exports = { repo, setup, requireFromRepo, requireThrough }

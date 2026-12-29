import { createRequire } from 'node:module'
import { test } from '@e2e-dev/web'
import { isNextDev, isTurbopack, type NextApp } from './next-app.ts'

type Conditions = typeof import('../../test/lib/gate/conditions.ts')
type ResolvedConfig = Parameters<
  Extract<ReturnType<Conditions['getCondition']>, { kind: 'lazy' }>['value']
>[0]

const { requireFromRepo, setup } = createRequire(import.meta.url)('./repo-require.cjs')
await setup()
const { getCondition }: Conditions = requireFromRepo('./test/lib/gate/conditions.ts')
const { evaluate, parse }: typeof import('../../test/lib/gate/expr.ts') = requireFromRepo(
  './test/lib/gate/expr.ts'
)
const { setGateTestContext }: typeof import('../../test/lib/gate/test-context.ts') =
  requireFromRepo('./test/lib/gate/test-context.ts')

// The same values `e2e-utils` publishes for the old suite.
setGateTestContext({
  mode: isNextDev ? 'dev' : 'start',
  bundler: isTurbopack ? 'turbopack' : process.env.NEXT_RSPACK ? 'rspack' : 'webpack',
  react18: Boolean(process.env.NEXT_TEST_REACT_VERSION?.startsWith('18')),
  wasm: Boolean(process.env.NEXT_TEST_WASM),
})

function holds(source: string, config?: ResolvedConfig) {
  return evaluate(parse(source).node, (name) => {
    const condition = getCondition(name)
    if (condition.kind === 'static') return condition.value()
    if (!config) throw new Error(`"${name}" depends on the app's config: use gate() in the body`)
    return condition.value(config)
  })
}

/** `// @force-gate <static>`: `test('...', { skip: forceGate('!dev') }, ...)`. */
export const forceGate = (source: string) => !holds(source) && `@force-gate ${source}`

/** `// @gate <static>`: `test('...', { fail: expectGate('!dev') }, ...)`. */
export const expectGate = (source: string) => !holds(source) && `@gate ${source}`

/** The runtime `gate()`, for conditions on the running app's resolved config. */
export async function gate(next: NextApp, source: string) {
  return holds(source, await next.call<ResolvedConfig>('getResolvedConfig'))
}

/** `// @force-gate <lazy>`: call first in the body or in a `beforeEach`. */
export async function forceGateLazy(next: NextApp, source: string) {
  test.skip(!(await gate(next, source)), `@force-gate ${source}`)
}

/** `// @gate <lazy>`: the rest of the test has to fail when the condition is false. */
export async function expectGateLazy(next: NextApp, source: string) {
  test.fail(!(await gate(next, source)), `@gate ${source}`)
}

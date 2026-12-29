// Ported from test/e2e/app-dir/cache-components-errors/error-attribution.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerErrorAttributionTests } from './error-attribution.util.ts'

const source = 'test/e2e/app-dir/cache-components-errors/error-attribution.test.ts'

// These tests run local builds to inspect prerender error diagnostics.
test.describe('Cache Components Errors', { skip: forceGate('!deploy') }, () => {
  runCacheComponentsErrorsTests(registerErrorAttributionTests, {
    source,
    prerenderVariant: 'standard',
  })
})

if (!isNextDev && process.env.NEXT_TEST_MODE !== 'deploy') {
  test.describe('Intercepted route prerender error hint', () => {
    const next = createNextApp({
      source,
      setup: { files: fileRef('fixtures/intercepted-route'), skipStart: true },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    for (const { args, name } of [
      { args: [], name: '[]' },
      { args: ['--debug-prerender'], name: '["--debug-prerender"]' },
    ]) {
      test(`explains how to reproduce the error in dev (build args: ${name})`, async () => {
        const { exitCode, cliOutput } = await next.call<{
          exitCode: string | number | null
          cliOutput: string
        }>('build', { args })

        expect(exitCode).toBe(1)
        expect(cliOutput).toContain('Route "/(.)photo/[id]"')
        expect(cliOutput).toContain('by running `next dev`, then navigate')
        expect(cliOutput).toContain('using a link from a page where the interception applies')
        expect(cliOutput).not.toContain('open "/(.)photo/[id]"')
      })
    }
  })
}

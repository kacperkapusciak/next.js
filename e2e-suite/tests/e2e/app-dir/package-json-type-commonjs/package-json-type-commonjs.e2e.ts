// Ported from test/e2e/app-dir/package-json-type-commonjs/package-json-type-commonjs.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

// This tests compilation and doesn't need to run in deploy.
test.describe(
  'generated server actions entrypoint compiles correctly when package.json has `"type": "commonjs"`',
  { skip: forceGate('!deploy') },
  () => {
    // This fixture reproduces a bug where setting `"type": "commonjs"` in
    // package.json would make turbopack error when compiling the generated server
    // actions entrypoint file.
    // Note that pages use `.mjs` so that ESM syntax is allowed --
    // there's currently no `.mtsx` extension that we can use to have JSX and ESM
    // work in a typescript file, so we have to use JS instead.
    registerTests('fixtures/server-action')
  }
)

// This tests compilation and doesn't need to run in deploy.
test.describe(
  'nested package.json can override `"type": "commonjs"` in root package.json',
  { skip: forceGate('!deploy') },
  () => {
    registerTests('fixtures/nested-package-json')
  }
)

function registerTests(fixture: string) {
  const next = createNextApp({
    source: 'test/e2e/app-dir/package-json-type-commonjs/package-json-type-commonjs.test.ts',
    setup: { files: fileRef(fixture), skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextStart) {
    test('does not error during build', async () => {
      const result = await next.call<{ exitCode: number }>('build')
      expect(result.exitCode).toBe(0)
    })
  } else {
    test.beforeAll(async () => {
      await next.call('start')
    })
    // In dev, we need to visit the page to trigger compilation.
    test('does not error in dev', { skip: forceGate('dev') }, async ({ browser }) => {
      await openPage(browser, next, '/')
      await overlay(browser).waitForNoRedbox()
    })
  }
}

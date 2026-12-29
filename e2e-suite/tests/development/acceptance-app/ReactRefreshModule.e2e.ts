// Ported from test/development/acceptance-app/ReactRefreshModule.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

test.describe('ReactRefreshModule app', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/ReactRefreshModule.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should allow any variable names', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next, new Map([]))
    const { session } = sandbox
    await session.waitForNoRedbox()

    const variables = ['_a', '_b', 'currentExports', 'prevExports', 'isNoLongerABoundary']

    for await (const variable of variables) {
      await session.patch(
        'app/page.js',
        outdent`
          'use client'
          import { default as ${variable} } from 'next/link'
          console.log({ ${variable} })
          export default function Page() {
            return null
          }
        `
      )
      await session.waitForNoRedbox()
      expect(await next.get<string>('cliOutput')).not.toContain(
        `'${variable}' has already been declared`
      )
    }
  })
})

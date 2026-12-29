// Ported from test/development/basic/styled-components-disabled.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'

// TODO: Somehow the warning doesn't show up with Turbopack, even though the transform is not enabled.
// TODO: It no longer shows up with Webpack either in tests.
test.describe(
  'styled-components SWC transform',
  { skip: 'the warning no longer shows up in tests' },
  () => {
    const next = createNextApp({
      source: 'test/development/basic/styled-components-disabled.test.ts',
      setup: {
        files: {
          'next.config.js': fileRef('styled-components-disabled/next.config.js'),
          pages: fileRef('styled-components-disabled/pages'),
        },
        dependencies: {
          'styled-components': '6.1.16',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should have hydration mismatch with styled-components transform disabled', async ({
      browser,
    }) => {
      // Compile /_error
      await openPage(browser, next, '/404')
      await openPage(browser, next, '/', { recordLogs: true, waitHydration: false })

      await expect(async () => {
        const logs = await browserLogs(browser)
        expect(logs).toEqual(
          expect.arrayContaining([
            {
              message: expect.stringContaining('https://react.dev/link/hydration-mismatch'),
              source: 'error',
            },
          ])
        )
      }).toPass({ timeout: 3_000 })
    })
  }
)

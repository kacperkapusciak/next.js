// Ported from test/development/basic/barrel-optimization/barrel-optimization-tremor.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('optimizePackageImports - mui', () => {
  const next = createNextApp({
    source: 'test/development/basic/barrel-optimization/barrel-optimization-tremor.test.ts',
    setup: {
      env: {
        NEXT_TEST_MODE: '1',
      },
      files: fileRef('fixture-tremor'),
      dependencies: {
        '@headlessui/react': '^1.7.18',
        '@headlessui/tailwindcss': '^0.2.0',
        '@remixicon/react': '^4.2.0',
        '@tremor/react': '^3.14.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work', async ({ browser }) => {
    // Without barrel optimization, the reproduction breaks.
    await openPage(browser, next, '/')

    // `waitForNoRedbox` gives the redbox 5 s to appear before checking.
    await wait(5000)
    const redbox = browser.locator(
      'nextjs-portal [aria-labelledby="nextjs__container_errors_label"]'
    )
    expect(await redbox.isVisible()).toBe(false)
  })
})

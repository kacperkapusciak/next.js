// Ported from test/e2e/app-dir/next-dist-client-esm-import/next-dist-client-esm-import.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import fixturePackage from '../../../../../test/e2e/app-dir/next-dist-client-esm-import/package.json' with { type: 'json' }
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('next-dist-client-esm-import', () => {
  const { dependencies } = fixturePackage

  const next = createNextApp({
    source:
      'test/e2e/app-dir/next-dist-client-esm-import/next-dist-client-esm-import.test.ts',
    setup: { dependencies },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should resolve ESM modules that have "next/dist/client" in their filename', async ({
    browser,
  }) => {
    // The filename for the client component module that's imported in this
    // fixture is: <node_modules>/@monorepo/adapter-next/dist/client/index.js
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('hello world')
  })
})

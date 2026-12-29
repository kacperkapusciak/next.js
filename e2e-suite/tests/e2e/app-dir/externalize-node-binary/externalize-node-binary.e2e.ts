// Ported from test/e2e/app-dir/externalize-node-binary/externalize-node-binary.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe(
  'externalize-node-binary',
  {
    skip: 'FIXME: er-enable when we have a better implementation of node binary resolving',
  },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/externalize-node-binary/externalize-node-binary.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render correctly when node_modules require node binary module', async ({
      browser,
    }) => {
      const { status } = await fetch(next.url + '/')
      expect(status).toBe(200)

      await openPage(browser, next, '/')
      await expect(browser.locator('p')).toHaveText('I am foo')
    })
  }
)

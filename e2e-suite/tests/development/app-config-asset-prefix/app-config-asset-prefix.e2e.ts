// Ported from test/development/app-config-asset-prefix/app-config-asset-prefix.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('App assetPrefix config', () => {
  const next = createNextApp({
    source: 'test/development/app-config-asset-prefix/app-config-asset-prefix.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render correctly with assetPrefix: "/"', async ({ browser }) => {
    await openPage(browser, next, '/')

    // `waitForNoRedbox` gives the redbox 5 s to appear before checking.
    await wait(5000)
    const redbox = browser.locator(
      'nextjs-portal [aria-labelledby="nextjs__container_errors_label"]'
    )
    expect(await redbox.isVisible()).toBe(false)
    await expect(browser.locator('#title')).toHaveText('IndexPage')
  })
})

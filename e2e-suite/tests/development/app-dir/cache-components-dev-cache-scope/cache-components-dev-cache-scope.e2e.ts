// Ported from test/development/app-dir/cache-components-dev-cache-scope/cache-components-dev-cache-scope.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('Cache Components Dev Errors', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/cache-components-dev-cache-scope/cache-components-dev-cache-scope.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not show a red box error on the SSR render', async ({ browser }) => {
    const readValue = async () => (await browser.locator('#value').first().textContent())!

    await openPage(browser, next, '/cached')
    await overlay(browser).waitForNoRedbox()
    let latestValue = await readValue()

    await browser.reload()
    await overlay(browser).waitForNoRedbox()
    let priorValue = latestValue
    latestValue = await readValue()

    expect(latestValue).toBe(priorValue)

    // The source retries this for 3 s, but the 5 s wait for no redbox leaves
    // room for one try.
    const expectNewValue = async () => {
      await overlay(browser).waitForNoRedbox()
      const priorValue = latestValue
      latestValue = await readValue()
      expect(latestValue).not.toBe(priorValue)
    }

    await browser.locator('#refresh').click()
    await expectNewValue()

    await browser.locator('#refresh').click()
    await expectNewValue()

    // TODO CI is too flakey to run tests like this b/c timing cannot be controlled.
    // we need to land this so we're deactivating these assertions for now.
    // you should be able to reproduce the assertions below when testing locally

    // await browser.locator('#reload').click()
    // await expectSameValue()

    // await browser.locator('#reload').click()
    // await expectSameValue()

    // await browser.locator('#refresh').click()
    // await expectNewValue()
  })

  test('should show a red box error on the SSR render when data is uncached', async ({
    browser,
  }) => {
    await openPage(browser, next, '/uncached')
    await overlay(browser).openRedbox()
    expect(await overlay(browser).getRedboxDescription()).toContain('during prerendering')

    await browser.reload()
    await overlay(browser).openRedbox()
    expect(await overlay(browser).getRedboxDescription()).toContain('during prerendering')
  })
})

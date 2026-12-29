// Ported from test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations-root-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { element } from '../../element.util.ts'

test.describe('cached navigations - root params', { skip: forceGate('!dev') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations-root-params.test.ts',
    setup: { files: fileRef('root-params') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test("does not reuse the initial page's embedded prefetch across root param values", async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/en/foo', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic slug: foo')
    await expect(await element(browser, '#cached-locale')).toHaveText('Cached locale: en')

    await act(async () => {
      await (await element(browser, 'a[href="/de/foo"]')).click()

      // The router keeps the resolved English page visible until the German
      // response arrives.
      await expect(await element(browser, '#cached-locale')).toHaveText('Cached locale: en')
      await expect(await element(browser, '#dynamic-boundary')).toHaveText('Dynamic slug: foo')
    })

    await expect(await element(browser, '#cached-locale')).toHaveText('Cached locale: de')
    await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic slug: foo')
  })

  test("reuses the initial page's embedded prefetch when only a fallback param changes", async ({
    browser,
  }) => {
    let act!: RouterAct
    await openPage(browser, next, '/en/foo', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic slug: foo')
    await expect(await element(browser, '#cached-locale')).toHaveText('Cached locale: en')

    // Wait for a real request first, so the hydration-time write has finished.
    await act(
      async () => {
        await (await element(browser, 'a[href="/en/hub"]')).click()
      },
      { includes: 'Hub page' }
    )

    await act(async () => {
      await (await element(browser, 'a[href="/en/bar"]')).click()

      // The router reuses the English page and shows a fallback until the new
      // slug's dynamic content arrives.
      await expect(await element(browser, '#cached-locale')).toHaveText('Cached locale: en')
      await expect(await element(browser, '#dynamic-boundary')).toHaveText('Loading dynamic...')
    })

    await expect(await element(browser, '#cached-locale')).toHaveText('Cached locale: en')
    await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic slug: bar')
  })
})

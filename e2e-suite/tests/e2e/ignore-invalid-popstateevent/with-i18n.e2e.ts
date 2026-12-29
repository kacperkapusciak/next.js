// Ported from test/e2e/ignore-invalid-popstateevent/with-i18n.test.ts
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const emitPopsStateEvent = (
  browser: Browser,
  state: { url: string; as: string; options: { locale: string }; __N: boolean; key: string }
) =>
  browser.evaluate(
    `window.dispatchEvent(new PopStateEvent("popstate", { state: ${JSON.stringify(state)} }))`
  )

test.describe('i18n: Event with stale state - static route previously was dynamic', () => {
  const next = createNextApp({
    source: 'test/e2e/ignore-invalid-popstateevent/with-i18n.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        'next.config.js': fileRef('app/next.config.js'),
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Ignore event without query param', async ({ browser }) => {
    await openPage(browser, next, '/sv/static')

    const state = {
      url: '/[dynamic]?',
      as: '/static',
      options: { locale: 'sv' },
      __N: true,
      key: '',
    }

    await expect(browser.locator('#page-type')).toHaveText('static')

    // 1st event is ignored
    await emitPopsStateEvent(browser, state)
    await waitFor(1000)
    expect(await browser.locator('#page-type').textContent()).toBe('static')

    // 2nd event isn't ignored
    await emitPopsStateEvent(browser, state)
    await expect(browser.locator('#page-type')).toHaveText('dynamic', { timeout: 30_000 })
  })

  test('Ignore event with query param', async ({ browser }) => {
    await openPage(browser, next, '/sv/static?param=1')

    const state = {
      url: '/[dynamic]?param=1',
      as: '/static?param=1',
      options: { locale: 'sv' },
      __N: true,
      key: '',
    }

    await expect(browser.locator('#page-type')).toHaveText('static')

    // 1st event is ignored
    await emitPopsStateEvent(browser, state)
    await waitFor(1000)
    expect(await browser.locator('#page-type').textContent()).toBe('static')

    // 2nd event isn't ignored
    await emitPopsStateEvent(browser, state)
    await expect(browser.locator('#page-type')).toHaveText('dynamic', { timeout: 30_000 })
  })

  test("Don't ignore event with different locale", async ({ browser }) => {
    await openPage(browser, next, '/sv/static?param=1')

    const state = {
      url: '/[dynamic]?param=1',
      as: '/static?param=1',
      options: { locale: 'en' },
      __N: true,
      key: '',
    }

    await expect(browser.locator('#page-type')).toHaveText('static')

    await emitPopsStateEvent(browser, state)
    await expect(browser.locator('#page-type')).toHaveText('dynamic', { timeout: 30_000 })
  })
})

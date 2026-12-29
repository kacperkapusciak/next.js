// Ported from test/e2e/ignore-invalid-popstateevent/without-i18n.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

type HistoryState = {
  url: string
  as: string
  options: Record<string, never>
  __N: true
  key: string
}

const emitPopsStateEvent = (browser: Browser, state: HistoryState) =>
  browser.evaluate((state: HistoryState) => {
    window.dispatchEvent(new PopStateEvent('popstate', { state }))
    return null
  }, state)

test.describe('Event with stale state - static route previously was dynamic', () => {
  const next = createNextApp({
    source: 'test/e2e/ignore-invalid-popstateevent/without-i18n.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        // Don't use next.config.js to avoid getting i18n
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Ignore event without query param', async ({ browser }) => {
    await openPage(browser, next, '/static')
    const pageType = browser.locator('#page-type')

    const state: HistoryState = {
      url: '/[dynamic]?',
      as: '/static',
      options: {},
      __N: true,
      key: '',
    }

    await expect(pageType).toHaveText('static')

    // 1st event is ignored
    await emitPopsStateEvent(browser, state)
    await wait(1000)
    expect(await pageType.textContent()).toBe('static')

    // 2nd event isn't ignored
    await emitPopsStateEvent(browser, state)
    await expect(pageType).toHaveText('dynamic', { timeout: 30_000 })
  })

  test('Ignore event with query param', async ({ browser }) => {
    await openPage(browser, next, '/static?param=1')
    const pageType = browser.locator('#page-type')

    const state: HistoryState = {
      url: '/[dynamic]?param=1',
      as: '/static?param=1',
      options: {},
      __N: true,
      key: '',
    }

    await expect(pageType).toHaveText('static')

    // 1st event is ignored
    await emitPopsStateEvent(browser, state)
    await wait(1000)
    expect(await pageType.textContent()).toBe('static')

    // 2nd event isn't ignored
    await emitPopsStateEvent(browser, state)
    await expect(pageType).toHaveText('dynamic', { timeout: 30_000 })
  })
})

// Ported from test/e2e/router-is-ready-app-gip/router-is-ready-app-gip.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('router.isReady with appGip', () => {
  const next = createNextApp({
    source: 'test/e2e/router-is-ready-app-gip/router-is-ready-app-gip.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const checkIsReadyValues = async (browser: Browser, expected: boolean[] = []) => {
    await expect
      .poll(
        async () =>
          JSON.stringify((await browser.evaluate<boolean[]>('window.isReadyValues')).sort()),
        { timeout: 3_000 }
      )
      .toBe(JSON.stringify(expected.sort()))
  }

  test('isReady should be true immediately for pages without getStaticProps', async ({
    browser,
  }) => {
    await openPage(browser, next, '/appGip')
    await checkIsReadyValues(browser, [true])
  })

  test('isReady should be true immediately for pages without getStaticProps, with query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/appGip?hello=world')
    await checkIsReadyValues(browser, [true])
  })

  test('isReady should be true immediately for getStaticProps page without query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp')
    await checkIsReadyValues(browser, [true])
  })

  test('isReady should be true after query update for getStaticProps page with query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp?hello=world')
    await checkIsReadyValues(browser, [false, true])
  })
})

// Ported from test/e2e/router-is-ready/router-is-ready.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('router.isReady', () => {
  const next = createNextApp({
    source: 'test/e2e/router-is-ready/router-is-ready.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const checkIsReadyValues = (browser: Browser, expected: boolean[]) =>
    expect
      .poll(async () => (await browser.evaluate<boolean[]>('window.isReadyValues')).sort(), {
        timeout: 3000,
      })
      .toEqual(expected.sort())

  test('isReady should be true immediately for getInitialProps page', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gip')
    await checkIsReadyValues(browser, [true])
  })

  test('isReady should be true immediately for getInitialProps page with query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gip?hello=world')
    await checkIsReadyValues(browser, [true])
  })

  test('isReady should be true immediately for getServerSideProps page', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gssp')
    await checkIsReadyValues(browser, [true])
  })

  test('isReady should be true immediately for getServerSideProps page with query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gssp?hello=world')
    await checkIsReadyValues(browser, [true])
  })

  test('isReady should be true immediately for auto-export page without query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/auto-export')
    await checkIsReadyValues(browser, [true])
  })

  test('isReady should be true after query update for auto-export page with query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/auto-export?hello=world')
    await checkIsReadyValues(browser, [false, true])
  })

  test('isReady should be true after query update for dynamic auto-export page without query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/auto-export/first')
    await checkIsReadyValues(browser, [false, true])
  })

  test('isReady should be true after query update for dynamic auto-export page with query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/auto-export/first?hello=true')
    await checkIsReadyValues(browser, [false, true])
  })

  test('isReady should be true after query update for getStaticProps page with query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp?hello=world')
    await checkIsReadyValues(browser, [false, true])
  })

  test('isReady should be true immediately for getStaticProps page without query', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp')
    await checkIsReadyValues(browser, [true])
  })
})

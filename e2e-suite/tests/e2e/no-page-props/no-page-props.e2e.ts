// Ported from test/e2e/no-page-props/no-page-props.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Error no pageProps', () => {
  const next = createNextApp({
    source: 'test/e2e/no-page-props/no-page-props.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load auto-export page correctly', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#index')).toHaveText('index')
    expect(await browser.evaluate('window.uncaughtErrors')).toEqual([])
  })

  test('should load getStaticProps page correctly', async ({ browser }) => {
    await openPage(browser, next, '/gsp')
    await expect(browser.locator('#gsp')).toHaveText('getStaticProps')
    expect(await browser.evaluate('window.uncaughtErrors')).toEqual([])
  })

  test('should load getServerSideProps page correctly', async ({ browser }) => {
    await openPage(browser, next, '/gssp')
    await expect(browser.locator('#gssp')).toHaveText('getServerSideProps')
    expect(await browser.evaluate('window.uncaughtErrors')).toEqual([])
  })

  test('should load 404 page correctly', async ({ browser }) => {
    await openPage(browser, next, '/non-existent')
    await expect(browser.locator('h2')).toHaveText(
      'Application error: a client-side exception has occurred (see the browser console for more information).'
    )
    expect(await browser.evaluate('window.uncaughtErrors')).toEqual([])
  })

  test('should navigate between pages correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.evaluate('window.beforeNav = "hi"')
    await browser.locator('#to-gsp').click()
    await browser.locator('#gsp').waitFor()

    await expect(browser.locator('#gsp')).toHaveText('getStaticProps')
    expect(await browser.evaluate('window.beforeNav')).toBe('hi')

    await browser.back()
    await browser.locator('#index').waitFor()
    expect(await browser.evaluate('window.beforeNav')).toBe('hi')

    await browser.locator('#to-gssp').click()
    await browser.locator('#gssp').waitFor()

    await expect(browser.locator('#gssp')).toHaveText('getServerSideProps')
    expect(await browser.evaluate('window.beforeNav')).toBe('hi')

    await browser.back()
    await browser.locator('#index').waitFor()
    expect(await browser.evaluate('window.beforeNav')).toBe('hi')

    await browser.locator('#to-404').click()
    await browser.locator('h2').waitFor()
    expect(await browser.evaluate('window.beforeNav')).toBeFalsy()
    await expect(browser.locator('h2')).toHaveText(
      'Application error: a client-side exception has occurred (see the browser console for more information).'
    )
    expect(await browser.evaluate('window.uncaughtErrors')).toEqual([])
  })
})

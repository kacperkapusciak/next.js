// Ported from test/production/with-electron/with-electron.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('with-electron', () => {
  const next = createNextApp({
    source: 'test/production/with-electron/with-electron.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the home page', async () => {
    const html = await (await fetch(next.url + '/')).text()
    expect(html).toContain('This is the home page')
  })

  test('should render the about page', async () => {
    const html = await (await fetch(next.url + '/about')).text()
    expect(html).toContain('This is the about page')
  })

  test('should do navigations via Link', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#about-via-link').click()
    await expect(browser.locator('#about-page p')).toHaveText('This is the about page')
  })

  test('should do navigations via Router', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#about-via-router').click()
    await expect(browser.locator('#about-page p')).toHaveText('This is the about page')
  })
})

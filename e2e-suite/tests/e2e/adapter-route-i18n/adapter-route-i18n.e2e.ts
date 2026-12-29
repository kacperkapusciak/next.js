// Ported from test/e2e/adapter-route-i18n/adapter-route-i18n.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('adapter-route-i18n', () => {
  const next = createNextApp({
    source: 'test/e2e/adapter-route-i18n/adapter-route-i18n.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each([
    { prefix: '', locale: 'en' },
    { prefix: '/fr', locale: 'fr' },
  ])('renders the $locale locale with a base path', async ({ prefix, locale }, { browser }) => {
    await openPage(browser, next, `/base${prefix}/legacy/one?term=kept`)
    await expect(browser.locator(`#${locale}-one`)).toHaveText(`${locale}:one`)
    expect(JSON.parse((await browser.locator('#query').textContent())!)).toEqual({
      slug: 'one',
      term: 'kept',
    })
  })

  test('navigates to an explicit locale without reloading the document', async ({ browser }) => {
    await openPage(browser, next, '/base/legacy/one')
    await browser.evaluate('window.__testDocument = "retained"')
    await browser.locator('#next-page').click()
    await expect(browser.locator('#fr-two')).toHaveText('fr:two')
    expect(JSON.parse((await browser.locator('#query').textContent())!)).toEqual({
      slug: 'two',
      term: 'next',
    })
    expect(new URL(await browser.url()).pathname).toBe('/base/fr/legacy/two')
    expect(await browser.evaluate('window.__testDocument')).toBe('retained')
  })
})

// Ported from test/development/app-dir/navigation-nested.test.ts
// Inlines registerNestedNavigationTests() from test/e2e/app-dir/navigation-nested-utils.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

/** `click().waitForElementByCss(selector)` */
async function clickAndWaitFor(browser: Browser, link: string, selector: string) {
  await browser.locator(link).click({ timeout: 5_000 })
  await browser.locator(selector).waitFor({ timeout: 10_000 })
}

/** `elementByCss(selector).text()`, compared. */
async function expectText(browser: Browser, selector: string, text: string) {
  await browser.locator(selector).waitFor({ timeout: 5_000 })
  await expect(browser.locator(selector)).toHaveText(text)
}

async function navigateCategories(
  browser: Browser,
  pages: ReadonlyArray<readonly [string, readonly string[]]>
) {
  for (const [category, subCategories] of pages) {
    const categoryPath = `/nested-navigation/${category.toLowerCase()}`
    const heading = `#all-${category.toLowerCase()}`
    await clickAndWaitFor(browser, `a[href="${categoryPath}"]`, heading)
    await expect(browser.locator(heading)).toHaveText(`All ${category}`)

    for (const subcategory of subCategories) {
      const id = subcategory.toLowerCase()
      await clickAndWaitFor(browser, `a[href="${categoryPath}/${id}"]`, `#${id}`)
      await expect(browser.locator(`#${id}`)).toHaveText(subcategory)
    }
  }
}

test.describe('app dir - navigation', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/navigation-nested.test.ts',
    setup: { files: fileRef('../../e2e/app-dir/navigation') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('nested navigation', () => {
    test('should navigate to nested pages', async ({ browser }) => {
      await openPage(browser, next, '/nested-navigation')
      await expectText(browser, 'h1', 'Home')

      await navigateCategories(browser, [
        ['Electronics', ['Phones', 'Tablets', 'Laptops']],
        ['Clothing', ['Tops', 'Shorts', 'Shoes']],
        ['Books', ['Fiction', 'Biography', 'Education']],
      ])
    })

    test('should load chunks correctly without double encoding of url', async ({ browser }) => {
      await openPage(browser, next, '/router')

      await clickAndWaitFor(browser, '#dynamic-link', '#dynamic-gsp-content')

      await expect(browser.locator('#dynamic-gsp-content')).toHaveText('slug:1')
    })
  })

  test.describe('navigations when attaching a Proxy to `window.Promise`', () => {
    test('should navigate without issue', async ({ browser }) => {
      await openPage(browser, next, '/nested-navigation')
      await browser.evaluate(() => {
        window.Promise = new Proxy(window.Promise, {})
        return null
      })

      await expectText(browser, 'h1', 'Home')

      await navigateCategories(browser, [
        ['Electronics', ['Phones', 'Tablets', 'Laptops']],
        ['Clothing', ['Tops', 'Shorts', 'Shoes']],
        ['Books', ['Fiction', 'Biography', 'Education']],
        ['Shoes', []],
      ])
    })
  })

  test.describe('navigating to dynamic params & changing the casing', () => {
    test('should load the page correctly', async ({ browser }) => {
      await openPage(browser, next, '/dynamic-param-casing-change')

      // note the casing here capitalizes `ParamA`
      await browser
        .locator("[href='/dynamic-param-casing-change/ParamA']")
        .click({ timeout: 5_000 })

      // Dev compiles each target route on demand. Wait for the destination to
      // render, because a slow compile can exceed retry()'s 3s default.

      // note the `paramA` casing has now changed
      await browser
        .locator("[href='/dynamic-param-casing-change/paramA/noParam']")
        .click({ timeout: 10_000 })

      await browser.locator('#no-param-page').waitFor({ timeout: 10_000 })
      await expect(browser.locator('body')).toContainText('noParam page')

      await browser.back()

      await browser
        .locator("[href='/dynamic-param-casing-change/paramA/paramB']")
        .click({ timeout: 5_000 })

      await browser.locator('#param-b-page').waitFor({ timeout: 10_000 })
      await expect(browser.locator('body')).toContainText('[paramB] page')
    })
  })

  test.describe('useRouter identity between navigations', () => {
    test('should preserve identity when navigating to the same page', async ({ browser }) => {
      await openPage(browser, next, '/use-router/same-page')

      await expectText(browser, '#count-from-server', '0')
      await expectText(browser, '#count-from-client-state', '0')
      await expectText(browser, '#router-change-count', '0')

      for (let i = 1; i <= 3; i++) {
        await browser.locator('#trigger-push').click({ timeout: 5_000 })
        await expect(async () => {
          expect(await browser.locator('#count-from-server').textContent()).toBe(`${i}`)
          // the client state is independent from the count we keep in the queryparam.
          // we expect it to stay mounted and thus keep its own count.
          // if it was getting unmounted, then its count of router changes would always stay at 0.
          expect(await browser.locator('#count-from-client-state').textContent()).toBe(`${i}`)
          expect(await browser.locator('#router-change-count').textContent()).toBe('0')
        }).toPass({ timeout: 3_000 })
      }
    })

    test('should preserve identity when navigating between different pages', async ({
      browser,
    }) => {
      await openPage(browser, next, '/use-router/shared-layout/one')

      await expectText(browser, 'h1', 'One')
      await expectText(browser, '#count-from-client-state', '0')
      await expectText(browser, '#router-change-count', '0')

      for (let i = 1; i <= 3; i++) {
        await browser.locator('#trigger-push').click({ timeout: 5_000 })
        await expect(async () => {
          expect(await browser.locator('h1').textContent()).toBe(i % 2 === 0 ? 'One' : 'Two')
          // we expect the client part to stay mounted and thus keep its own count.
          // if it was getting unmounted, then its count of router changes would always be 0.
          expect(await browser.locator('#count-from-client-state').textContent()).toBe(`${i}`)
          expect(await browser.locator('#router-change-count').textContent()).toBe('0')
        }).toPass({ timeout: 3_000 })
      }
    })
  })
})

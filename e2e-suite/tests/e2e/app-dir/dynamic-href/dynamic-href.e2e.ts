// Ported from test/e2e/app-dir/dynamic-href/dynamic-href.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'

test.describe('dynamic-href', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/dynamic-href/dynamic-href.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should error when using dynamic href.pathname in app dir', async ({ browser }) => {
      await openPage(browser, next, '/object')

      await expectRedbox(
        browser,
        `
       {
         "description": "Dynamic href \`/object/[slug]\` found in <Link> while using the \`/app\` router, this is not supported. Read more: https://nextjs.org/docs/messages/app-dir-dynamic-href",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/object/page.js (5:5) @ HomePage
       > 5 |     <Link
           |     ^",
         "stack": [
           "HomePage app/object/page.js (5:5)",
         ],
       }
      `
      )

      // Fix error
      const pageContent = await next.call<string>('readFile', 'app/object/page.js')
      await next.patchFile(
        'app/object/page.js',
        pageContent.replace("pathname: '/object/[slug]'", "pathname: '/object/slug'")
      )
      await browser.locator('#link').first().waitFor({ timeout: 10_000 })
      await expect(browser.locator('#link').first()).toHaveText('to slug')

      // Navigate to new page
      await browser.locator('#link').first().click()
      await browser.locator('#pathname').first().waitFor({ timeout: 10_000 })
      await expect(browser.locator('#pathname').first()).toHaveText('/object/slug')
      await expect(browser.locator('#slug').first()).toHaveText('1')
    })

    test('should error when using dynamic href in app dir', async ({ browser }) => {
      await openPage(browser, next, '/string')

      await expectRedbox(
        browser,
        `
       {
         "description": "Dynamic href \`/object/[slug]\` found in <Link> while using the \`/app\` router, this is not supported. Read more: https://nextjs.org/docs/messages/app-dir-dynamic-href",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/string/page.js (5:5) @ HomePage
       > 5 |     <Link id="link" href="/object/[slug]">
           |     ^",
         "stack": [
           "HomePage app/string/page.js (5:5)",
         ],
       }
      `
      )
    })
  } else {
    test('should not error on /object in prod', async ({ browser }) => {
      await openPage(browser, next, '/object')
      await expect(browser.locator('#link').first()).toHaveText('to slug')
    })
    test('should not error on /string in prod', async ({ browser }) => {
      await openPage(browser, next, '/string')
      await expect(browser.locator('#link').first()).toHaveText('to slug')
    })
  }
})

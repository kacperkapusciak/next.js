// Ported from test/e2e/app-document/client.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Document and App - Client side', () => {
  const next = createNextApp({ source: 'test/e2e/app-document/client.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should share module state with pages', async ({ browser }) => {
    await openPage(browser, next, '/shared')

    await expect(browser.locator('#currentstate')).toHaveText('UPDATED CLIENT')
  })

  if (isNextDev) {
    test('should detect the changes to pages/_app.js and display it', async ({ browser }) => {
      const appPath = 'pages/_app.js'
      const originalContent = await next.call<string>('readFile', appPath)
      try {
        await openPage(browser, next, '/')
        await expect(browser.locator('#hello-hmr')).toHaveText('Hello HMR')

        // change the content
        const editedContent = originalContent.replace('Hello HMR', 'Hi HMR')
        await next.patchFile(appPath, editedContent)

        await expect(browser.locator('body')).toContainText('Hi HMR', { timeout: 3_000 })

        // add the original content
        await next.patchFile(appPath, originalContent)

        await expect(browser.locator('body')).toContainText('Hello HMR', { timeout: 3_000 })
      } finally {
        await next.patchFile(appPath, originalContent)
      }
    })

    test('should detect the changes to pages/_document.js and display it', async ({ browser }) => {
      const appPath = 'pages/_document.js'
      const originalContent = await next.call<string>('readFile', appPath)
      try {
        await openPage(browser, next, '/')
        await expect(browser.locator('#hello-hmr')).toHaveText('Hello HMR')

        const editedContent = originalContent.replace('Hello Document HMR', 'Hi Document HMR')

        // change the content
        await next.patchFile(appPath, editedContent)

        await expect(browser.locator('body')).toContainText('Hi Document HMR', { timeout: 3_000 })

        // add the original content
        await next.patchFile(appPath, originalContent)

        await expect(browser.locator('body')).toContainText('Hello Document HMR', {
          timeout: 3_000,
        })
      } finally {
        await next.patchFile(appPath, originalContent)
      }
    })

    test('should keep state between page navigations', async ({ browser }) => {
      await openPage(browser, next, '/')

      const randomNumber = await browser.locator('#random-number').textContent()

      await browser.locator('#about-link').click()
      await browser.locator('.page-about').waitFor({ timeout: 10_000 })
      const switchedRandomNumer = await browser.locator('#random-number').textContent()

      expect(switchedRandomNumer).toBe(randomNumber)
    })
  }
})

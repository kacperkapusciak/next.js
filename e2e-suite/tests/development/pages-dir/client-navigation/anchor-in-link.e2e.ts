// Ported from test/development/pages-dir/client-navigation/anchor-in-link.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const waitFor = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test.describe('Client Navigation', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/anchor-in-link.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('with <a/> tag inside the <Link />', () => {
    test('should navigate the page', async ({ browser }) => {
      await openPage(browser, next, '/nav/about')
      await browser.locator('#home-link').click()
      await browser.locator('.nav-home').waitFor()

      await expect(browser.locator('p').first()).toHaveText('This is the home.')
    })

    test('should not navigate if the <a/> tag has a target', async ({ browser }) => {
      await openPage(browser, next, '/nav')

      await browser.locator('#increase').click()
      await browser.locator('#target-link').click()

      await waitFor(1000)

      await expect(browser.locator('#counter')).toHaveText('Counter: 1')
    })

    test('should not navigate if the click-event is modified', async ({ browser }) => {
      await openPage(browser, next, '/nav')

      await browser.locator('#increase').click()

      const key = process.platform === 'darwin' ? 'Meta' : 'Control'

      await browser.keyboard.down(key)

      await browser.locator('#in-svg-link').click()

      await browser.keyboard.up(key)
      await waitFor(1000)

      await expect(browser.locator('#counter')).toHaveText('Counter: 1')
    })

    test('should not reload when link in svg is clicked', async ({ browser }) => {
      await openPage(browser, next, '/nav')
      await browser.evaluate('window.hello = true')
      await browser.locator('#in-svg-link').click()
      await browser.locator('.nav-about').waitFor()

      expect(await browser.evaluate('window.hello')).toBe(true)
    })
  })
})

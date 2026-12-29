// Ported from test/e2e/app-dir/cache-components/cache-components.server-action.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('cache-components', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/cache-components/cache-components.server-action.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not fail decoding server action arguments', async ({ browser }) => {
    await openPage(browser, next, '/server-action')
    await expect(browser.locator('p').first()).toHaveText('initial')
    await browser.locator('button').first().click()

    await expect(browser.locator('p').first()).toHaveText('result', { timeout: 3_000 })
  })

  test('should not have cache components errors when encoding bound args for inline server actions', async ({
    browser,
  }) => {
    await openPage(browser, next, '/server-action-inline')
    await expect(browser.locator('p').first()).toHaveText('initial')
    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
    }

    await browser.locator('button').first().click()
    await expect(browser.locator('p').first()).toHaveText('result and more and even more', {
      timeout: 3_000,
    })

    expect(await next.get<string>('cliOutput')).not.toContain(
      'Error: Route "/server-action-inline"'
    )
  })

  test('should prerender pages with inline server actions', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/server-action-inline')).text())

    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
    }
  })

  // The fixture keeps the post in module memory, which a deployment
  // doesn't share across requests.
  test(
    'uses fresh server data for an uncontrolled input without an action redirect',
    { skip: forceGate('!deploy') },
    async ({ browser }) => {
      await openPage(browser, next, '/server-action-uncontrolled-form')
      const title = browser.locator('[data-testid="post-title"]:visible').first()
      await title.waitFor({ timeout: 5_000 })
      const initialTitle = await title.textContent()

      const input = browser.locator('[data-testid="inline-title-input"]')
      await input.waitFor({ timeout: 5_000 })
      expect(await input.inputValue()).toBe(initialTitle!)
      await input.fill('Post 1 inline')
      await browser.locator('[data-testid="save-inline-post"]').click()

      await expect(async () => {
        expect(new URL(await browser.url()).pathname).toBe('/server-action-uncontrolled-form')
        expect(await title.textContent()).toBe('Post 1 inline')
        expect(await input.getAttribute('value')).toBe('Post 1 inline')
        expect(await input.inputValue()).toBe('Post 1 inline')
      }).toPass({ timeout: 3_000 })
    }
  )

  // The fixture keeps the post in module memory, which a deployment
  // doesn't share across requests.
  test(
    'uses fresh server data for an uncontrolled input after an action redirect',
    { skip: forceGate('!deploy') },
    async ({ browser }) => {
      await openPage(browser, next, '/server-action-uncontrolled-form')

      const editLink = browser.locator('a[href="/server-action-uncontrolled-form/edit"]')
      await editLink.click()

      // Cached pages stay in the document, hidden.
      const title = browser.locator('[data-testid="post-title"]:visible').first()
      const input = browser.locator('[data-testid="title-input"]:visible').first()
      await input.waitFor({ timeout: 5_000 })
      expect(await input.inputValue()).not.toBe('Post 1 v2')
      await input.fill('Post 1 v2')
      await browser.locator('[data-testid="save-post"]').click()

      await title.waitFor({ timeout: 5_000 })
      await expect(async () => {
        expect(new URL(await browser.url()).pathname).toBe('/server-action-uncontrolled-form')
        expect(await title.textContent()).toBe('Post 1 v2')
      }).toPass({ timeout: 3_000 })

      await editLink.click()

      await input.waitFor({ timeout: 5_000 })
      await expect(async () => {
        expect(new URL(await browser.url()).pathname).toBe('/server-action-uncontrolled-form/edit')
        expect(await input.inputValue()).toBe('Post 1 v2')
      }).toPass({ timeout: 3_000 })
    }
  )
})

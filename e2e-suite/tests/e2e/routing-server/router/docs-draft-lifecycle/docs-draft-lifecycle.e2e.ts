// Ported from test/e2e/routing-server/router/docs-draft-lifecycle/docs-draft-lifecycle.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../../support/live-page.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// Draft Mode as documented at https://nextjs.org/docs/app/guides/draft-mode
test.describe('documented Draft Mode browser lifecycle', () => {
  const next = createNextApp({
    source: 'test/e2e/routing-server/router/docs-draft-lifecycle/docs-draft-lifecycle.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('isolates an editor from a public browser and restores the public view on disable', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const publicMode = browser.locator('#mode')
    const publicValueText = browser.locator('#value')

    // `browser` is one context. Use an independent one so the editor and the
    // public visitor have different cookie jars.
    const instance = livePage().context().browser()
    if (!instance) throw new Error('Expected a browser instance')
    const editorContext = await instance.newContext()
    const editor = await editorContext.newPage()

    try {
      await editor.goto(next.url)
      const publicValue = (await publicValueText.textContent())!
      expect(publicValue).toBeTruthy()
      await expect(publicMode).toHaveText('public')
      expect(await editor.locator('#mode').innerText()).toBe('public')
      if (!next.isNextDev) {
        expect(await editor.locator('#value').innerText()).toBe(publicValue)
      }

      await editor.goto(`${next.url}/enable`)
      await editor.locator('#mode').waitFor()
      await expect.poll(() => editor.locator('#mode').innerText(), { timeout: 3_000 }).toBe('draft')
      const firstDraftValue = await editor.locator('#value').innerText()
      expect(firstDraftValue).not.toBe(publicValue)

      await editor.reload()
      expect(await editor.locator('#mode').innerText()).toBe('draft')
      expect(await editor.locator('#value').innerText()).not.toBe(firstDraftValue)

      await browser.reload()
      expect(await publicMode.textContent()).toBe('public')
      if (!next.isNextDev) {
        expect(await publicValueText.textContent()).toBe(publicValue)
      }

      await editor.goto(`${next.url}/disable`)
      await editor.locator('#mode').waitFor()
      await expect
        .poll(() => editor.locator('#mode').innerText(), { timeout: 3_000 })
        .toBe('public')
      if (!next.isNextDev) {
        expect(await editor.locator('#value').innerText()).toBe(publicValue)
      }

      await editor.reload()
      expect(await editor.locator('#mode').innerText()).toBe('public')
      if (!next.isNextDev) {
        expect(await editor.locator('#value').innerText()).toBe(publicValue)
      }
    } finally {
      await editorContext.close()
    }
  })

  test('sets and deletes the bypass cookie and keeps draft responses private', async () => {
    const enabled = await fetch(next.url + '/enable', { redirect: 'manual' })
    expect(enabled.status).toBe(307)
    const setCookie = enabled.headers.get('set-cookie')!
    expect(setCookie).toContain('__prerender_bypass=')
    const cookie = setCookie.split(';', 1)[0]

    const draft = await fetch(next.url + '/', { headers: { cookie } })
    expect(draft.status).toBe(200)
    expect(draft.headers.get('cache-control')).toContain('no-store')
    if (!next.isNextDev) {
      expect(draft.headers.get('cache-control')).toContain('private')
    }
    expect(await draft.text()).toContain('draft')

    const disabled = await fetch(next.url + '/disable', {
      redirect: 'manual',
      headers: { cookie },
    })
    expect(disabled.status).toBe(307)
    expect(disabled.headers.get('set-cookie')).toMatch(
      /__prerender_bypass=;.*Expires=Thu, 01 Jan 1970/i
    )
  })
})

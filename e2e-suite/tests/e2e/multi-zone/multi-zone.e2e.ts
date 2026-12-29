// Ported from test/e2e/multi-zone/multi-zone.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev, regExp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

/** `elementByCss().text()`: waits for the first match, then reads it once. */
async function text(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return (await element.textContent()) ?? ''
}

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely mutates files in the isolated local fixture after setup.
test.describe('multi-zone', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/multi-zone/multi-zone.test.ts',
    setup: {
      files: fileRef('app'),
      buildCommand: 'pnpm build',
      startCommand: isNextDev ? 'pnpm dev' : 'pnpm start',
      serverReadyPattern: regExp(/Next mode: (production|development)/),
      packageJson: {
        scripts: {
          dev: 'node server.js',
          build: 'next build apps/host && next build apps/guest',
          start: 'NODE_ENV=production node server.js',
          'post-build': 'echo done',
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each([
    { pathname: '/', content: ['hello from host app'] },
    { pathname: '/guest', content: ['hello from guest app'] },
    {
      pathname: '/blog/post-1',
      content: ['hello from host app /blog/[slug]'],
    },
    {
      pathname: '/guest/blog/post-1',
      content: ['hello from guest app /blog/[slug]'],
    },
    {
      pathname: '/guest/another/post-1',
      content: ['hello from guest app /another/[slug]'],
    },
  ])('should correctly respond for $pathname', async ({ pathname, content }) => {
    const res = await fetch(next.url + pathname, {
      redirect: 'manual',
    })
    expect(res.status).toBe(200)

    const html = await res.text()

    for (const item of content) {
      expect(html).toContain(item)
    }
  })

  if (isNextDev) {
    async function runHMRTest(browser: Browser, app: string) {
      const isHostApp = app === 'host'
      await openPage(browser, next, isHostApp ? '/' : `/${app}`)
      await expect(browser.locator('body')).toContainText(`hello from ${app} app`)
      const initialTimestamp = await text(browser, '#now')

      expect(await text(browser, 'body')).not.toContain('hmr content')

      await wait(1000)

      // verify that the page isn't unexpectedly reloading in the background
      expect(await text(browser, '#now')).toBe(initialTimestamp)

      // trigger HMR
      const filePath = `apps/${app}/pages/index.tsx`
      const content = await next.call<string>('readFile', filePath)

      const patchedContent = content.replace(
        `const editedContent = ''`,
        `const editedContent = 'hmr content'`
      )
      await next.patchFile(filePath, patchedContent)

      await expect(browser.locator('body').first()).toHaveText(/hmr content/, { timeout: 30_000 })

      // restore original content
      await next.patchFile(filePath, content)
    }

    test('should support HMR in both apps', async ({ browser }) => {
      await runHMRTest(browser, 'host')
      await runHMRTest(browser, 'guest')
    })
  }
})

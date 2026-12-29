// Ported from test/production/prerender-export/prerender-export.test.ts
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { startStaticServer } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

// This suite controls the local build lifecycle directly, which deployment tests cannot reproduce.
test.describe('SSG Prerender export', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/production/prerender-export/prerender-export.test.ts',
    setup: {
      skipStart: true,
      dependencies: {
        firebase: '7.14.5',
      },
    },
  })

  let server: Server | undefined
  let baseUrl: string
  let buildId: string

  test.beforeAll(async () => {
    await next.start()
    await next.call('build')
    const exportDir = path.join(next.testDir, 'out')
    server = await startStaticServer(exportDir)
    baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`
    buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
  })

  test.afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => {
        server!.close(() => resolve())
        // `close()` only calls back once every connection has ended. Destroy
        // any socket a client (the browser or a keep-alive fetch) still holds
        // open, so teardown does not hang until the hook times out.
        server!.closeAllConnections()
      })
    }
    await next.stop()
  })

  test('should copy prerender files and honor exportTrailingSlash', async () => {
    const routes = ['/another', '/something', '/blog/post-1', '/blog/post-2/comment-2']

    for (const route of routes) {
      await next.call('readFile', `out${route}/index.html`)
      await next.call('readFile', `out/_next/data/${buildId}${route}.json`)
    }
  })

  test('should navigate between pages successfully', async ({ browser }) => {
    const toBuild = [
      '/',
      '/another',
      '/something',
      '/normal',
      '/blog/post-1',
      '/blog/post-1/comment-1',
      '/catchall/first',
    ]

    await waitFor(2500)

    await Promise.all(toBuild.map(async (pg) => (await fetch(baseUrl + pg)).text()))

    const waitForElement = (selector: string) =>
      browser.locator(selector).waitFor({ timeout: 10_000 })
    const text = browser.locator('p').first()

    await openPage(browser, next, '/', { baseUrl })
    await expect(text).toHaveText(/hello.*?world/)

    async function goFromHomeToAnother() {
      await browser.evaluate('window.beforeAnother = true')
      await browser.locator('#another').click()
      await waitForElement('#home')
      await text.waitFor({ timeout: 5_000 })
      expect(await browser.evaluate('window.beforeAnother === true')).toBe(true)
      await expect(text).toHaveText(/hello.*?world/)
    }
    await goFromHomeToAnother()

    async function goFromAnotherToHome() {
      await browser.evaluate('window.didTransition = 1')
      await browser.locator('#home').click()
      await waitForElement('#another')
      await expect(text).toHaveText(/hello.*?world/)
      expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)
    }
    await goFromAnotherToHome()

    // Client-side SSG data caching test
    {
      await waitFor(2000)
      await goFromHomeToAnother()
      const snapTime = (await browser.locator('#anotherTime').textContent())!
      await waitFor(2000)
      await goFromAnotherToHome()
      await goFromHomeToAnother()
      const nextTime = (await browser.locator('#anotherTime').textContent())!
      expect(snapTime).toMatch(nextTime)
      await goFromAnotherToHome()
    }

    // go to /something
    await browser.locator('#something').click()
    await waitForElement('#home')
    await expect(text).toHaveText(/hello.*?world/)
    expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)

    // go to /
    await browser.locator('#home').click()
    await waitForElement('#post-1')

    // go to /blog/post-1
    await browser.locator('#post-1').click()
    await waitForElement('#home')
    await expect(text).toHaveText(/Post:.*?post-1/)
    expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)

    // go to /
    await browser.locator('#home').click()
    await waitForElement('#comment-1')

    // go to /index
    await browser.locator('#to-nested-index').click()
    await waitForElement('#home')
    await expect(text).toHaveText(/hello nested index/)

    // go to /
    await browser.locator('#home').click()
    await waitForElement('#comment-1')

    // go to /catchall-optional
    await browser.locator('#catchall-optional-root').click()
    await waitForElement('#home')
    await expect(text).toHaveText(/Catch all: \[\]/)
    expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)

    // go to /
    await browser.locator('#home').click()
    await waitForElement('#comment-1')

    // go to /dynamic/[first]
    await browser.locator('#dynamic-first').click()
    await waitForElement('#home')
    await expect(browser.locator('#param')).toHaveText(/Hi \[first\]!/)
    expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)

    // go to /
    await browser.locator('#home').click()
    await waitForElement('#comment-1')

    // go to /dynamic/[second]
    await browser.locator('#dynamic-second').click()
    await waitForElement('#home')
    await expect(browser.locator('#param')).toHaveText(/Hi \[second\]!/)
    expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)

    // go to /
    await browser.locator('#home').click()
    await waitForElement('#comment-1')

    // go to /catchall-explicit/[first]/[second]
    await browser.locator('#catchall-explicit-string').click()
    await waitForElement('#home')
    await expect(browser.locator('#catchall')).toHaveText(/Hi \[first\] \[second\]/)
    expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)

    // go to /
    await browser.locator('#home').click()
    await waitForElement('#comment-1')

    // go to /catchall-explicit/[third]/[fourth]
    await browser.locator('#catchall-explicit-object').click()
    await waitForElement('#home')
    await expect(browser.locator('#catchall')).toHaveText(/Hi \[third\] \[fourth\]/)
    expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)

    // go to /
    await browser.locator('#home').click()
    await waitForElement('#comment-1')

    // go to /catchall-optional/value
    await browser.locator('#catchall-optional-value').click()
    await waitForElement('#home')
    await expect(text).toHaveText(/Catch all: \[value\]/)
    expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)

    // go to /
    await browser.locator('#home').click()
    await waitForElement('#comment-1')

    // go to /blog/post-1/comment-1
    await browser.locator('#comment-1').click()
    await waitForElement('#home')
    await expect(browser.locator('p:nth-child(2)').first()).toHaveText(/Comment:.*?comment-1/)
    expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)

    // go to /catchall/first
    await browser.locator('#home').click()
    await waitForElement('#to-catchall')
    await browser.locator('#to-catchall').click()
    await waitForElement('#catchall')
    await expect(browser.locator('#catchall')).toHaveText(/Hi.*?first/)
    expect(await browser.evaluate('window.didTransition ?? null')).toBe(1)
  })
})

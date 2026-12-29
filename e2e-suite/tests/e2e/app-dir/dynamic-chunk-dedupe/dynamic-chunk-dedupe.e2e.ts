// Ported from test/e2e/app-dir/dynamic-chunk-dedupe/dynamic-chunk-dedupe.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

type Tracked = { chunkRequests: string[]; pageErrors: Error[] }

function track(): Tracked & {
  beforePageLoad: (page: LivePage) => void
} {
  const tracked: Tracked = { chunkRequests: [], pageErrors: [] }
  return {
    ...tracked,
    beforePageLoad(page) {
      page.on('request', (request) => {
        const url = new URL(request.url())
        if (url.pathname.includes('/_next/static/') && /\.(js|css)$/.test(url.pathname)) {
          tracked.chunkRequests.push(url.pathname + url.search)
        }
      })
      page.on('pageerror', (error: Error) => {
        tracked.pageErrors.push(error)
      })
    },
  }
}

function duplicateRequests(chunkRequests: string[]) {
  const counts = new Map<string, number>()
  for (const request of chunkRequests) {
    const pathname = request.split('?')[0]
    counts.set(pathname, (counts.get(pathname) ?? 0) + 1)
  }
  return [...counts].filter(([, count]) => count > 1)
}

// A duplicate tag may be served from the memory cache without a new request,
// so also check the DOM directly.
function duplicateTags(browser: Browser) {
  return browser.evaluate(() => {
    const seen = new Map<string, number>()
    const elements = document.querySelectorAll(
      // `noModule` polyfill scripts are not Turbopack chunks. With partial
      // prerendering the resumed stream repeats them, which is unrelated.
      'script[src*="/_next/static/"]:not([nomodule]), link[rel=stylesheet][href*="/_next/static/"]'
    )
    for (const element of Array.from(elements)) {
      const url = element.getAttribute('src') ?? element.getAttribute('href')
      const key = `${element.tagName} ${url!.split('?')[0]}`
      seen.set(key, (seen.get(key) ?? 0) + 1)
    }
    return [...seen].filter(([, count]) => count > 1)
  })
}

test.describe('dynamic-chunk-dedupe', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/dynamic-chunk-dedupe/dynamic-chunk-dedupe.test.ts',
    setup: {
      // Keep the `deploymentId` from next.config.ts in effect (instead of the
      // test harness's immutable assets) so chunk URLs carry `?dpl=`.
      disableAutoSkewProtection: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load every dynamic chunk exactly once', async ({ browser }) => {
    const t = track()
    await openPage(browser, next, '/', {
      beforePageLoad: t.beforePageLoad,
    })

    for (const id of ['#widget-a', '#widget-b', '#widget-c', '#styled-server', '#styled-client']) {
      await browser.locator(id).first().waitFor({ timeout: 5_000 })
    }
    await expect(async () => {
      await expect(browser.locator('#widget-a').first()).toHaveText('widget a')
      await expect(browser.locator('#widget-b').first()).toHaveText('widget b')
      await expect(browser.locator('#widget-c').first()).toHaveText('widget c')
      expect(await computedCss(browser, '#styled-server', 'color')).toBe('rgb(0, 128, 0)')
      expect(await computedCss(browser, '#styled-client', 'color')).toBe('rgb(0, 0, 255)')
    }).toPass({ timeout: 3_000 })

    expect(t.pageErrors).toEqual([])

    // The chunk loader must recognize the `<script>` / `<link>` tags already in
    // the DOM (including their query suffix) instead of requesting them again.
    expect(duplicateRequests(t.chunkRequests)).toEqual([])
    expect(await duplicateTags(browser)).toEqual([])

    if (!isNextDeploy) {
      // Deployments set their own deployment id.
      expect(t.chunkRequests.some((url) => url.includes('dpl=dynamic-chunk-dedupe'))).toBe(true)
    }
  })

  test('should load a next/dynamic chunk announced by a streamed boundary exactly once', async ({
    browser,
  }) => {
    const t = track()
    await openPage(browser, next, '/streamed', {
      beforePageLoad: t.beforePageLoad,
    })

    await browser.locator('#streamed-widget').first().waitFor({ timeout: 5_000 })
    await expect(async () => {
      expect(await computedCss(browser, '#streamed-widget', 'color')).toBe('rgb(220, 20, 60)')
    }).toPass({ timeout: 3_000 })

    expect(t.pageErrors).toEqual([])
    expect(duplicateRequests(t.chunkRequests)).toEqual([])
    expect(await duplicateTags(browser)).toEqual([])
  })

  /**
   * Loads `/on-demand`, clicks the button and returns the chunk URLs (with
   * their query) that the click requested.
   */
  async function discoverOnDemandChunks(browser: Browser) {
    const t = track()
    await openPage(browser, next, '/on-demand', {
      beforePageLoad: t.beforePageLoad,
    })
    await browser.locator('#load').first().waitFor({ timeout: 10_000 })
    const before = t.chunkRequests.length
    await browser.locator('#load').first().click()
    await browser.locator('#on-demand-widget').first().waitFor({ timeout: 10_000 })
    const urls = [...new Set(t.chunkRequests.slice(before))]
    return {
      scripts: urls.filter((url) => url.split('?')[0].endsWith('.js')),
      styles: urls.filter((url) => url.split('?')[0].endsWith('.css')),
    }
  }

  // The Turbopack runtime only looks for existing chunk tags in `<head>`.
  test(
    'should ignore chunk tags in the body when loading a chunk',
    { skip: forceGate('turbopack') },
    async ({ browser }) => {
      const { scripts, styles } = await discoverOnDemandChunks(browser)
      expect(scripts.length).toBeGreaterThan(0)
      expect(styles.length).toBeGreaterThan(0)

      const t = track()
      await openPage(browser, next, '/on-demand', {
        beforePageLoad: t.beforePageLoad,
      })
      await browser.locator('#load').first().waitFor({ timeout: 10_000 })

      // Inert copies of the chunk tags: they neither execute nor apply. If the
      // runtime treated them as the chunk's tags, it would wait forever for the
      // script to register and the stylesheet would never apply.
      await browser.evaluate(
        ({ scripts, styles }) => {
          for (const src of scripts) {
            const script = document.createElement('script')
            script.type = 'text/plain'
            script.setAttribute('src', src)
            script.dataset.copy = 'body'
            document.body.appendChild(script)
          }
          for (const href of styles) {
            const link = document.createElement('link')
            link.rel = 'stylesheet'
            link.media = 'not all'
            link.setAttribute('href', href)
            link.dataset.copy = 'body'
            document.body.appendChild(link)
          }
          return null
        },
        { scripts, styles }
      )

      await browser.locator('#load').first().click()
      await browser.locator('#on-demand-widget').first().waitFor({ timeout: 5_000 })
      await expect(async () => {
        expect(await computedCss(browser, '#on-demand-widget', 'color')).toBe('rgb(128, 0, 128)')
      }).toPass({ timeout: 3_000 })

      // The runtime inserted its own tags into `<head>` instead.
      const headUrls = await browser.evaluate(() =>
        Array.from(document.head.querySelectorAll('script[src], link[rel=stylesheet]')).map(
          (el) => (el.getAttribute('src') ?? el.getAttribute('href'))!.split('?')[0]
        )
      )
      for (const url of [...scripts, ...styles]) {
        expect(headUrls).toContain(url.split('?')[0])
      }
      expect(t.pageErrors).toEqual([])
    }
  )

  // HMR only removes the chunk tags it finds in `<head>`.
  test(
    'should only remove head chunk tags when a CSS chunk is unloaded',
    { skip: forceGate('turbopack && dev') },
    async ({ browser }) => {
      const { styles } = await discoverOnDemandChunks(browser)
      expect(styles.length).toBeGreaterThan(0)

      await openPage(browser, next, '/on-demand')
      await browser.locator('#load').first().click()
      await browser.locator('#on-demand-widget').first().waitFor({ timeout: 5_000 })
      await expect(async () => {
        expect(await computedCss(browser, '#on-demand-widget', 'color')).toBe('rgb(128, 0, 128)')
      }).toPass({ timeout: 3_000 })

      await browser.evaluate((styles) => {
        for (const href of styles) {
          for (const [parent, rel, copy] of [
            [document.head, 'stylesheet', 'head'],
            [document.body, 'stylesheet', 'body'],
            [document.body, 'preload', 'body-preload'],
          ] as const) {
            const link = document.createElement('link')
            link.rel = rel
            if (rel === 'stylesheet') link.media = 'not all'
            else link.as = 'style'
            link.setAttribute('href', href)
            link.dataset.copy = copy
            parent.appendChild(link)
          }
        }
        return null
      }, styles)

      // Dropping the CSS import removes the CSS chunk, which unloads it.
      await next.patchFile(
        'app/on-demand/on-demand-widget.tsx',
        (content) =>
          content!
            .replace("import styles from './on-demand-widget.module.css'\n", '')
            .replace(' className={styles.text}', ''),
        // `patchFile` runs its callback from the app host's messages, outside this test.
        // Bound to the test, e2e does not cancel its steps.
        AsyncResource.bind(async () => {
          await browser.locator('#on-demand-widget').first().waitFor({ timeout: 5_000 })
          await expect(async () => {
            expect(await computedCss(browser, '#on-demand-widget', 'color')).toBe('rgb(0, 0, 0)')
            expect(
              await browser.evaluate(() => document.querySelectorAll('[data-copy=head]').length)
            ).toBe(0)
          }).toPass({ timeout: 3_000 })
          expect(
            await browser.evaluate(() =>
              Array.from(document.querySelectorAll('[data-copy]')).map(
                (el) => (el as HTMLElement).dataset.copy!
              )
            )
          ).toEqual(styles.flatMap(() => ['body', 'body-preload']))
        })
      )
    }
  )
})

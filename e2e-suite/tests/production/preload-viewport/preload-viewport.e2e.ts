// Ported from test/production/preload-viewport/preload-viewport.test.ts
// Sandbox: webpack
import { spawn, type ChildProcess } from 'node:child_process'
import path from 'node:path'
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot, loadRepoHelper } from '../../../support/overlay.ts'

const { getClientBuildManifestLoaderChunkUrlPath } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

/** An attribute of every match, or an empty string where it is missing. */
const attributes = (browser: Browser, selector: string, name: string) =>
  browser.evaluate(
    ([target, attribute]: string[]) =>
      [...document.querySelectorAll(target)].map(
        (element) => element.getAttribute(attribute) ?? ''
      ),
    [selector, name]
  )

const prefetchHrefs = (browser: Browser) => attributes(browser, 'link[rel=prefetch]', 'href')
const scriptSrcs = (browser: Browser) => attributes(browser, 'script:not([async])', 'src')

const containing = (chunk: string) => expect.arrayContaining([expect.stringContaining(chunk)])

const cachedDataPaths = async (browser: Browser) => {
  const hrefs = await browser.evaluate<string[]>('Object.keys(window.next.router.sdc)')
  return hrefs.map((href) => new URL(href).pathname)
}

const retry = { timeout: 3_000 }

// This suite controls the local build lifecycle directly, which deployment tests cannot reproduce.
test.describe('Prefetching Links in viewport', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/production/preload-viewport/preload-viewport.test.ts',
    setup: {
      skipStart: true,
      dependencies: {
        'http-proxy': '1.18.1',
      },
    },
  })

  let proxyChild: ChildProcess | undefined
  let baseUrl: string
  let buildId: string

  const chunkOf = (page: string) => getClientBuildManifestLoaderChunkUrlPath(next.testDir, page)

  async function getDataRequests(): Promise<string[]> {
    const res = await fetch(`${baseUrl}/_test/data-requests`)
    const data = (await res.json()) as { nextDataRequests: string[] }
    return data.nextDataRequests
  }

  async function resetDataRequests() {
    await fetch(`${baseUrl}/_test/data-requests/reset`)
  }

  async function setStall(on: boolean) {
    await fetch(`${baseUrl}/_test/stall/${on ? 'on' : 'off'}`)
  }

  test.beforeAll(async () => {
    await next.start()
    await next.call('build')
    buildId = await next.call<string>('readFile', '.next/BUILD_ID')
    await next.call('start', { skipBuild: true })

    const child = spawn(process.execPath, [path.join(next.testDir, 'server.js'), next.url, '0'], {
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    proxyChild = child

    const proxyPort = await new Promise<number>((resolve, reject) => {
      let buf = ''
      const onData = (chunk: Buffer) => {
        buf += chunk.toString()
        const m = buf.match(/__PORT__:(\d+)/)
        if (m) {
          child.stdout!.off('data', onData)
          resolve(Number(m[1]))
        }
      }
      child.stdout!.on('data', onData)
      child.once('exit', (code) => {
        reject(new Error(`proxy server exited early with code ${code}`))
      })
    })
    baseUrl = `http://localhost:${proxyPort}`
  })

  test.afterAll(async () => {
    proxyChild?.kill()
    await next.stop()
  })

  test('should de-dupe inflight SSG requests', async ({ browser }) => {
    await resetDataRequests()
    await openPage(browser, next, '/', { baseUrl })
    await browser.evaluate(`(function navigate() {
      window.next.router.push('/ssg/slow')
      window.next.router.push('/ssg/slow')
      window.next.router.push('/ssg/slow')
      return null
    })()`)
    await browser.locator('#content').waitFor({ timeout: 10_000 })
    const dataRequests = await getDataRequests()
    expect(dataRequests.filter((reqUrl) => reqUrl.includes('/ssg/slow.json')).length).toBe(2)
  })

  test('should handle timed out prefetch correctly', async ({ browser }) => {
    try {
      await setStall(true)
      await openPage(browser, next, '/', { baseUrl })

      await browser.locator('#scroll-to-another').click()
      // wait for preload to timeout
      await waitFor(6 * 1000)

      await browser.locator('#link-another').click()
      await browser.locator('#another').waitFor({ timeout: 10_000 })

      await expect(browser.locator('#another')).toHaveText('Hello world')
    } finally {
      await setStall(false)
    }
  })

  test('should prefetch with link in viewport onload', async ({ browser }) => {
    await openPage(browser, next, '/', { baseUrl })

    await expect.poll(() => prefetchHrefs(browser), retry).toEqual(containing(chunkOf('/first')))
  })

  test('should prefetch with non-bot UA', async ({ browser }) => {
    await openPage(
      browser,
      next,
      `/bot-user-agent?useragent=${encodeURIComponent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/105.0.0.0 Safari/537.36'
      )}`,
      { baseUrl }
    )
    await expect.poll(() => prefetchHrefs(browser), retry).toHaveLength(1)
  })

  test('should not prefetch with bot UA', async ({ browser }) => {
    await openPage(
      browser,
      next,
      `/bot-user-agent?useragent=${encodeURIComponent(
        'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/W.X.Y.Z Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
      )}`,
      { baseUrl }
    )
    expect(await prefetchHrefs(browser)).toHaveLength(0)
  })

  test('should prefetch rewritten href with link in viewport onload', async ({ browser }) => {
    await openPage(browser, next, '/rewrite-prefetch', { baseUrl })

    await expect
      .poll(() => prefetchHrefs(browser), retry)
      .toEqual(containing(chunkOf('/ssg/dynamic/[slug]')))
    expect(await cachedDataPaths(browser)).toEqual([`/_next/data/${buildId}/ssg/dynamic/one.json`])
  })

  test('should prefetch with link in viewport when href changes', async ({ browser }) => {
    await openPage(browser, next, '/', { baseUrl })
    await browser.locator('button').click()

    const chunkFirst = chunkOf('/first')
    const chunkAnother = chunkOf('/another')

    await expect(async () => {
      const hrefs = await prefetchHrefs(browser)
      expect(hrefs.some((href) => href.includes(chunkFirst))).toBe(true)
      expect(hrefs.some((href) => href.includes(chunkAnother))).toBe(true)
    }).toPass(retry)
  })

  test('should prefetch with link in viewport on scroll', async ({ browser }) => {
    await openPage(browser, next, '/', { baseUrl })
    await browser.locator('#scroll-to-another').click()

    await expect.poll(() => prefetchHrefs(browser), retry).toEqual(containing(chunkOf('/another')))
  })

  test('should prefetch with link in viewport and inject script on hover', async ({ browser }) => {
    await openPage(browser, next, '/', { baseUrl })
    await browser.locator('#scroll-to-another').click()

    await expect.poll(() => prefetchHrefs(browser), retry).toEqual(containing(chunkOf('/another')))

    await browser.locator('#link-another').hover()

    await expect.poll(() => scriptSrcs(browser), retry).toEqual(containing(chunkOf('/another')))
  })

  test('should inject script on hover with prefetching disabled', async ({ browser }) => {
    await openPage(browser, next, '/prefetch-disabled', { baseUrl })

    const chunkAnother = chunkOf('/another')
    await expect.poll(() => prefetchHrefs(browser), retry).not.toEqual(containing(chunkAnother))

    const hasAnotherScript = async () =>
      (await scriptSrcs(browser)).some((src) => src.includes(chunkAnother))

    expect(await hasAnotherScript()).toBe(false)
    await browser.locator('#link-another').hover()
    await expect.poll(hasAnotherScript, retry).toBe(true)
  })

  test('should inject script on hover with prefetching disabled and fetch data', async ({
    browser,
  }) => {
    await openPage(browser, next, '/prefetch-disabled-ssg', { baseUrl })

    const chunkBasic = chunkOf('/ssg/basic')
    const hasSsgScript = async () =>
      (await scriptSrcs(browser)).some((src) => src.includes(chunkBasic))

    await waitFor(2 * 1000)
    expect(await hasSsgScript()).toBe(false)
    expect(await cachedDataPaths(browser)).toEqual([])
    await browser.locator('#link-ssg').hover()
    await expect(async () => {
      expect(await hasSsgScript()).toBe(true)
      expect(await cachedDataPaths(browser)).toEqual([`/_next/data/${buildId}/ssg/basic.json`])
    }).toPass(retry)
  })

  test('should inject a <script> tag when onMouseEnter (even with invalid ref)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/invalid-ref', { baseUrl })
    await browser.locator('#btn-link').hover()

    await expect.poll(() => scriptSrcs(browser), retry).toEqual(containing(chunkOf('/another')))
  })

  test('should not have unhandledRejection when failing to prefetch on link', async ({
    browser,
  }) => {
    await openPage(browser, next, '/', { baseUrl })
    await browser.evaluate(`(function() {
      window.addEventListener('unhandledrejection', function (err) {
        window.hadUnhandledReject = true;
      })
      window.next.router.push('/invalid-prefetch');
      return null
    })()`)

    expect(await browser.evaluate('window.hadUnhandledReject ?? null')).toBeFalsy()

    await browser.locator('#invalid-link').waitFor({ timeout: 10_000 })
    await browser.locator('#invalid-link').hover()
    expect(await browser.evaluate('window.hadUnhandledReject ?? null')).toBeFalsy()
  })

  test('should not prefetch when prefetch is explicitly set to false', async ({ browser }) => {
    await openPage(browser, next, '/opt-out', { baseUrl })

    await expect
      .poll(() => prefetchHrefs(browser), retry)
      .not.toEqual(containing(chunkOf('/another')))
  })

  test(
    'should not prefetch already loaded scripts',
    { skip: isTurbopack && 'the source skips it with Turbopack' },
    async ({ browser }) => {
      await openPage(browser, next, '/', { baseUrl })

      const loadedSrcs = await browser.evaluate<string[]>(`(function() {
      return Array.from(document.querySelectorAll('script'))
        .map(function(el) {
          return el.src && new URL(el.src).pathname
        }).filter(Boolean)
    })()`)

      await browser.evaluate('next.router.prefetch("/").then(() => null)')

      const linkHrefs = await browser.evaluate<string[]>(`(function() {
      return Array.from(document.querySelectorAll('link'))
        .map(function(el) {
          return el.href && new URL(el.href).pathname
        }).filter(Boolean)
    })()`)

      expect(loadedSrcs.some((src) => src.includes('pages/index-'))).toBe(true)
      expect(linkHrefs.some((href) => href.includes('pages/index-'))).toBe(false)
    }
  )

  test('should not duplicate prefetches', async ({ browser }) => {
    await openPage(browser, next, '/multi-prefetch', { baseUrl })

    const hrefs = await prefetchHrefs(browser)
    hrefs.sort()

    expect(hrefs).toEqual([...new Set(hrefs)])

    const chunk = chunkOf('/dynamic/[hello]')
    expect(hrefs.some((e) => e.includes(chunk))).toBe(true)
  })

  test('should not re-prefetch for an already prefetched page', async ({ browser }) => {
    await openPage(browser, next, '/', { baseUrl })

    await expect.poll(() => prefetchHrefs(browser), retry).toEqual(containing(chunkOf('/first')))

    await browser.evaluate(`(function() {
      window.calledPrefetch = false
      window.next.router.prefetch = function() {
        window.calledPrefetch = true
        return Promise.resolve()
      }
      window.next.router.push('/de-duped')
      return null
    })()`)
    await expect
      .poll(() => browser.evaluate(() => document.documentElement.innerHTML), retry)
      .toMatch(/to \/first/)
    const calledPrefetch = await browser.evaluate('window.calledPrefetch')
    expect(calledPrefetch).toBe(false)
  })

  test('should prefetch with a different asPath for a prefetched page', async ({ browser }) => {
    await openPage(browser, next, '/', { baseUrl })
    await browser.evaluate(`(function() {
      window.calledPrefetch = false
      window.next.router.prefetch = function() {
        window.calledPrefetch = true
        return Promise.resolve()
      }
      window.next.router.push('/not-de-duped')
      return null
    })()`)
    await expect.poll(() => browser.evaluate('window.calledPrefetch'), retry).toBe(true)
  })

  test('should correctly omit pre-generated dynamic pages from SSG manifest', async () => {
    const content = await next.call<string>(
      'readFile',
      path.join('.next', 'static', buildId, '_ssgManifest.js')
    )

    const self: { __SSG_MANIFEST?: Set<string> } = {}
    new Function('self', content)(self)
    await expectInlineSnapshot(
      [...self.__SSG_MANIFEST!].sort(),
      `
      [
        "/[...rest]",
        "/ssg/basic",
        "/ssg/catch-all/[...slug]",
        "/ssg/dynamic-nested/[slug1]/[slug2]",
        "/ssg/dynamic/[slug]",
        "/ssg/slow",
      ]
    `
    )
  })

  test('should prefetch data files', async ({ browser }) => {
    await openPage(browser, next, '/ssg/fixture', { baseUrl })

    await expect
      .poll(async () => (await cachedDataPaths(browser)).sort(), retry)
      .toEqual([
        `/_next/data/${buildId}/ssg/basic.json`,
        `/_next/data/${buildId}/ssg/catch-all/foo.json`,
        `/_next/data/${buildId}/ssg/catch-all/foo/bar.json`,
        `/_next/data/${buildId}/ssg/catch-all/one.json`,
        `/_next/data/${buildId}/ssg/catch-all/one/two.json`,
        `/_next/data/${buildId}/ssg/dynamic-nested/foo/bar.json`,
        `/_next/data/${buildId}/ssg/dynamic-nested/one/two.json`,
        `/_next/data/${buildId}/ssg/dynamic/one.json`,
        `/_next/data/${buildId}/ssg/dynamic/two.json`,
      ])
  })

  test('should prefetch data files when mismatched', async ({ browser }) => {
    await openPage(browser, next, '/ssg/fixture/mismatch', { baseUrl })

    await expect
      .poll(async () => (await cachedDataPaths(browser)).sort(), retry)
      .toEqual([
        `/_next/data/${buildId}/ssg/catch-all/foo.json`,
        `/_next/data/${buildId}/ssg/catch-all/foo/bar.json`,
        `/_next/data/${buildId}/ssg/catch-all/one.json`,
        `/_next/data/${buildId}/ssg/catch-all/one/two.json`,
        `/_next/data/${buildId}/ssg/dynamic-nested/foo/bar.json`,
        `/_next/data/${buildId}/ssg/dynamic-nested/one/two.json`,
        `/_next/data/${buildId}/ssg/dynamic/one.json`,
        `/_next/data/${buildId}/ssg/dynamic/two.json`,
      ])
  })
})

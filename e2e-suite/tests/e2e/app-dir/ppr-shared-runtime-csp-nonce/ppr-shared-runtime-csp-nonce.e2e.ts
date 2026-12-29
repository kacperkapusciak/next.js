// Ported from test/e2e/app-dir/ppr-shared-runtime-csp-nonce/ppr-shared-runtime-csp-nonce.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { splitResponseWithPPRSentinel } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/ppr.ts')
>('test/lib/e2e-utils/ppr.ts')

// The inlined chunk-group bootstrap that `experimental.turbopackSharedRuntime`
// emits: `(globalThis["TURBOPACK"] || ...).push({"otherChunks":...})`.
const BOOTSTRAP_MARKER = '"otherChunks"'

function getNonce(csp: string | null): string {
  const match = csp?.match(/'nonce-([^']+)'/)
  if (!match) throw new Error(`Expected a nonce in the CSP header: ${csp}`)
  return match[1]
}

function getBootstrapScripts(html: string) {
  const $ = cheerio.load(html)
  return $('script:not([src])')
    .toArray()
    .filter((element) => $(element).html()!.includes(BOOTSTRAP_MARKER))
    .map((element) => ({ nonce: $(element).attr('nonce') }))
}

// The params of the (single) bootstrap `globalThis[...].push(<params>)`.
function getBootstrapParams(html: string): {
  otherChunks: Array<string | { path: string }>
} {
  const $ = cheerio.load(html)
  const script = $('script:not([src])')
    .toArray()
    .map((element) => $(element).html()!)
    .find((content) => content.includes(BOOTSTRAP_MARKER))!
  const start = script.indexOf('.push(') + '.push('.length
  return JSON.parse(script.slice(start, script.lastIndexOf(')')))
}

async function expectNoUnexpectedCspViolations(browser: Browser) {
  const logs = await browserLogs(browser)
  const cspViolations = logs.filter(
    (log) =>
      log.message.includes('Content Security Policy') &&
      // React's `$RT` timing script in the static shell has no nonce
      // either. It doesn't affect hydration, so only the inline scripts
      // that matter are checked below.
      !log.message.includes('Executing inline script')
  )
  expect(cspViolations).toEqual([])
  const inlineViolations = logs.filter((log) => log.message.includes('Executing inline script'))
  // At most the `$RT` script may be blocked.
  expect(inlineViolations.length).toBeLessThanOrEqual(1)
}

async function expectCounterWorks(browser: Browser) {
  await browser.locator('#counter[data-hydrated="true"]').waitFor({ timeout: 10_000 })
  await browser.locator('#counter').click()
  await expect(browser.locator('#counter')).toHaveText('1', { timeout: 3_000 })
}

// The shared runtime (and thus the inlined bootstrap) only exists in Turbopack
// production builds.
test.describe('ppr-shared-runtime-csp-nonce', { skip: forceGate('!dev && turbopack') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/ppr-shared-runtime-csp-nonce/ppr-shared-runtime-csp-nonce.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should emit the bootstrap with the request nonce in the resumed dynamic part, not in the static shell', async () => {
    let csp: string | null = null
    const [staticPart, dynamicPart] = await splitResponseWithPPRSentinel(async () => {
      const res = await fetch(next.url + '/')
      csp = res.headers.get('content-security-policy')
      return res.body
    })
    const nonce = getNonce(csp)
    // The fixture allows the Vercel toolbar that preview deployments inject.
    expect(csp).toContain(`script-src 'self' 'nonce-${nonce}' https://vercel.live;`)

    expect(dynamicPart).not.toBe('')
    expect(getBootstrapScripts(staticPart)).toEqual([])
    expect(getBootstrapScripts(dynamicPart)).toEqual([{ nonce }])
  })

  test('should emit the bootstrap with the nonce of a report-only CSP in the resumed dynamic part', async () => {
    let csp: string | null = null
    const [staticPart, dynamicPart] = await splitResponseWithPPRSentinel(async () => {
      const res = await fetch(next.url + '/?csp=report-only')
      expect(res.headers.get('content-security-policy')).toBeNull()
      csp = res.headers.get('content-security-policy-report-only')
      return res.body
    })
    const nonce = getNonce(csp)

    expect(getBootstrapScripts(staticPart)).toEqual([])
    expect(getBootstrapScripts(dynamicPart)).toEqual([{ nonce }])
  })

  test('should emit the bootstrap without a nonce in the resumed dynamic part when there is no CSP', async () => {
    const [staticPart, dynamicPart] = await splitResponseWithPPRSentinel(async () => {
      const res = await fetch(next.url + '/?csp=none')
      expect(res.headers.get('content-security-policy')).toBeNull()
      return res.body
    })

    expect(getBootstrapScripts(staticPart)).toEqual([])
    expect(getBootstrapScripts(dynamicPart)).toEqual([{ nonce: undefined }])
  })

  test('should hydrate under a nonce-based CSP without CSP violations for the bootstrap', async ({
    browser,
  }) => {
    await openPage(browser, next, '/', { recordLogs: true })

    await expectCounterWorks(browser)
    const dynamic = browser.locator('#dynamic').first()
    await dynamic.waitFor({ timeout: 5_000 })
    await expect(dynamic).toHaveText('dynamic')

    await expectNoUnexpectedCspViolations(browser)
  })

  test('should hydrate when the resumed bootstrap runs after the shared runtime has loaded', async ({
    browser,
  }) => {
    // The resume usually reaches the browser after the static shell, e.g. when
    // a CDN serves the shell and the resume comes from a function, by which
    // point the (cached) shared runtime and the entry's chunks may already
    // have run. Make that ordering deterministic: load every chunk of the
    // entry with blocking scripts in the head, so they all run before the
    // parser reaches the bootstrap in the resumed part. The runtime then
    // instantiates the entry from within the inline bootstrap script.
    await openPage(browser, next, '/', {
      pushErrorAsConsoleLog: true,
      async beforePageLoad(page) {
        await page.route(
          (url) => url.pathname === '/',
          async (route) => {
            const response = await route.fetch()
            let html = await response.text()

            const blockingScripts = getBootstrapParams(html)
              .otherChunks.map((chunk) => (typeof chunk === 'string' ? chunk : chunk.path))
              .filter((path) => path.endsWith('.js'))
              .map((path) => `<script src="/_next/${path}"></script>`)
              .join('')

            html = html
              .replace(/(<script src="[^"]+") async=""/g, '$1')
              .replace('</head>', `${blockingScripts}</head>`)
            await route.fulfill({ response, body: html })
          }
        )
      },
    })

    await expectCounterWorks(browser)

    const pageErrors = (await browserLogs(browser)).filter(
      (log) =>
        log.source === 'error' &&
        // React's `$RT` timing script in the static shell has no nonce.
        !log.message.includes('Content Security Policy')
    )
    expect(pageErrors).toEqual([])
  })

  test('should keep the bootstrap inline in fully static pages', async ({ browser }) => {
    const html = await (await fetch(next.url + '/static')).text()
    expect(getBootstrapScripts(html)).toEqual([{ nonce: undefined }])

    await openPage(browser, next, '/static')
    await expectCounterWorks(browser)
  })
})

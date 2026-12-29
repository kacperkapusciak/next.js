// Ported from test/e2e/app-dir/app-root-params-getters/simple.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  createSandbox,
  loadRepoHelper,
  overlay,
  overlayBrowser,
} from '../../../../support/overlay.ts'

const { createRequestTracker } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/request-tracker.ts')
>('test/lib/e2e-utils/request-tracker.ts')

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('app-root-param-getters - simple', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-root-params-getters/simple.test.ts',
    setup: { files: fileRef('fixtures/simple') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let currentCliOutputIndex = 0
  test.beforeEach(async () => {
    await resetCliOutput()
  })

  const getCliOutput = async () => {
    const cliOutput = await next.get<string>('cliOutput')
    if (cliOutput.length < currentCliOutputIndex) {
      // cliOutput shrank since we started the test, so something (like a `sandbox`) reset the logs
      currentCliOutputIndex = 0
    }
    return cliOutput.slice(currentCliOutputIndex)
  }

  const resetCliOutput = async () => {
    currentCliOutputIndex = (await next.get<string>('cliOutput')).length
  }

  const render$ = async (pathname: string) =>
    cheerio.load(await (await fetch(next.url + pathname)).text())

  test('should allow reading root params', async () => {
    const params = { lang: 'en', locale: 'us' }
    const $ = await render$(`/${params.lang}/${params.locale}`)
    expect($('p').text()).toBe(`hello world ${JSON.stringify(params)}`)
  })

  test('should allow reading root params in nested pages', async () => {
    const rootParams = { lang: 'en', locale: 'us' }
    const dynamicParams = { slug: '1' }
    const $ = await render$(`/${rootParams.lang}/${rootParams.locale}/other/${dynamicParams.slug}`)
    expect($('#dynamic-params').text()).toBe(dynamicParams.slug)
    expect($('#root-params').text()).toBe(JSON.stringify(rootParams))
  })

  test('should allow reading catch-all root params', async () => {
    const params = { path: ['foo', 'bar'] }
    const $ = await render$(`/catch-all/${params.path.join('/')}`)
    expect($('p').text()).toBe(JSON.stringify(params))
  })

  test('should allow reading optional catch-all root params', async () => {
    {
      const params = { path: undefined }
      const $ = await render$(`/optional-catch-all`)
      expect($('p').text()).toBe(JSON.stringify(params))
    }
    {
      const params = { path: ['foo', 'bar'] }
      const $ = await render$(`/optional-catch-all/${params.path.join('/')}`)
      expect($('p').text()).toBe(JSON.stringify(params))
    }
  })

  test('should render the not found page without errors', async ({ browser }) => {
    await openPage(browser, next, '/')
    const message = browser.locator('h2').first()
    await message.waitFor({ timeout: 5_000 })
    await expect(message).toHaveText('This page could not be found.')
    if (next.isNextDev) {
      await overlay(browser).waitForNoRedbox()
    }
  })

  if (isNextDev) {
    test('should not generate getters for non-root params', async ({ browser }) => {
      const rootParams = { lang: 'en', locale: 'us' }
      const dynamicParams = { slug: 'foo' }

      try {
        await using _sandbox = await createSandbox(
          browser,
          next,
          new Map([
            [
              'app/[lang]/[locale]/other/[slug]/page.tsx',
              outdent`
              import { lang, locale, slug } from 'next/root-params';
              export default async function Page() {
                return JSON.stringify({ lang: await lang(), locale: await locale(), slug: await slug() });
              }
            `,
            ],
          ]),
          `/${rootParams.lang}/${rootParams.locale}/other/${dynamicParams.slug}`
        )

        await expect
          .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
          .toContain(
            next.isTurbopack
              ? `Export slug doesn't exist in target module`
              : `Attempted import error: 'slug' is not exported from 'next/root-params' (imported as 'slug').`
          )
      } finally {
        // Workaround: `createSandbox` stops next and does not restart it, so subsequent tests would fail
        await next.call('start')
      }
    })
  }

  test('should error when used in a server action', async ({ browser }) => {
    const params = { lang: 'en', locale: 'us' }
    await openPage(browser, next, `/${params.lang}/${params.locale}/server-action`)
    const tracker = createRequestTracker(overlayBrowser(browser))
    const [, response] = await tracker.captureResponse(
      async () => {
        const submit = browser.locator('button[type="submit"]').first()
        await submit.waitFor({ timeout: 5_000 })
        await submit.click()
      },
      {
        request: {
          method: 'POST',
          pathname: `/${params.lang}/${params.locale}/server-action`,
        },
      }
    )
    expect(response.status()).toBe(500)
    if (!isNextDeploy) {
      expect(await getCliOutput()).toContain(
        "`import('next/root-params').lang()` was used inside a Server Action. This is not supported. Functions from 'next/root-params' can only be called in the context of a route."
      )
    }
    if (next.isNextDev) {
      // The browser also forwards the resulting uncaught error to the terminal,
      // asynchronously. Wait for it, so that it doesn't end up in the CLI output
      // of the next test, which asserts that this error is absent.
      await expect
        .poll(getCliOutput, { timeout: 3_000 })
        .toContain(
          "[browser] Uncaught Error: `import('next/root-params').lang()` was used inside a Server Action."
        )
    }
  })

  test('should not error when rerendering the page after a server action', async ({ browser }) => {
    const params = { lang: 'en', locale: 'us' }
    await openPage(browser, next, `/${params.lang}/${params.locale}/rerender-after-server-action`)
    const rootParams = browser.locator('#root-params').first()
    await rootParams.waitFor({ timeout: 5_000 })
    await expect(rootParams).toHaveText(`${params.lang} ${params.locale}`)
    const timestamp = browser.locator('#timestamp').first()
    await timestamp.waitFor({ timeout: 5_000 })
    const initialDate = await timestamp.textContent()

    // Run a server action and rerender the page
    const tracker = createRequestTracker(overlayBrowser(browser))
    const [, response] = await tracker.captureResponse(
      async () => {
        const submit = browser.locator('button[type="submit"]').first()
        await submit.waitFor({ timeout: 5_000 })
        await submit.click()
      },
      {
        request: {
          method: 'POST',
          pathname: `/${params.lang}/${params.locale}/rerender-after-server-action`,
        },
      }
    )
    // We're using lang() outside of an action, so we should see no errors
    expect(response.status()).toBe(200)
    if (!isNextDeploy) {
      expect(await getCliOutput()).not.toContain(
        "`import('next/root-params').lang()` was used inside a Server Action. This is not supported. Functions from 'next/root-params' can only be called in the context of a route."
      )
    }

    // The page should've been rerendered because of the cookie update
    await timestamp.waitFor({ timeout: 5_000 })
    await expect.poll(() => timestamp.textContent(), { timeout: 3_000 }).not.toBe(initialDate)

    // It should still display correct root params
    await rootParams.waitFor({ timeout: 5_000 })
    await expect(rootParams).toHaveText(`${params.lang} ${params.locale}`)
  })

  // TODO(root-params): add support for route handlers
  test('should error when used in a route handler (until we implement it)', async () => {
    const params = { lang: 'en', locale: 'us' }
    const response = await fetch(`${next.url}/${params.lang}/${params.locale}/route-handler`)
    expect(response.status).toBe(500)
    if (!isNextDeploy) {
      expect(await getCliOutput()).toContain(
        "Route /[lang]/[locale]/route-handler used `import('next/root-params').lang()` inside a Route Handler. Support for this API in Route Handlers is planned for a future version of Next.js."
      )
    }
  })
})

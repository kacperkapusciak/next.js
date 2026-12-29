// Ported from test/e2e/app-dir/static-to-partial-rsc/static-to-partial-rsc.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { livePage } from '../../../../support/live-page.ts'
import { createRouterAct } from '../../../../support/router-act.ts'
import { element } from '../element.util.ts'

// The legacy builder omits the RSC continuation for static build outputs.
test.describe(
  'static-to-partial RSC',
  { skip: forceGate('prefetching && (!deploy || adapter)') },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/static-to-partial-rsc/static-to-partial-rsc.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

    test.each(['navigation', 'runtime-prefetch', 'runtime-shell'])(
      'renders %s with request data after revalidation',
      async (kind, { browser }) => {
        const pathname = '/static-to-partial-rsc/' + kind
        const initial = await render(pathname)
        expect(initial('#build-content').text()).toBe('Build-time content')

        const revalidation = await fetch(
          next.url + '/static-to-partial-rsc/revalidate?' + new URLSearchParams({ path: pathname }),
          { method: 'POST' }
        )
        expect(revalidation.status).toBe(200)

        // Wait for invalidation to replace the build output before opening the
        // router.
        await expect
          .poll(async () => (await render(pathname))('#caller').text(), { timeout: 10_000 })
          .toBe('Caller: none')

        for (const caller of ['first', 'second']) {
          // An option makes `openPage` start on a new page, as `next.browser()` did.
          await openPage(browser, next, '/', { beforePageLoad() {} })
          const act = createRouterAct(livePage(), { includeAppShellRequests: true })

          try {
            await browser.setCookies([{ url: next.url, name: 'caller', value: caller }])
            await browser.evaluate('window.__beforeNavigation = true')

            if (kind === 'navigation') {
              await act(
                async () => {
                  await (await element(browser, `input[data-link-accordion="${pathname}"]`)).click()
                  await (await element(browser, `a[href="${pathname}"]`)).click()
                },
                { includes: 'Caller: ' + caller }
              )
            } else {
              await act(
                async () => {
                  await (await element(browser, `input[data-link-accordion="${pathname}"]`)).click()
                },
                {
                  includes: kind === 'runtime-prefetch' ? 'Prefetch content' : 'Caller: ' + caller,
                  kind: 'runtime',
                }
              )

              await act(
                async () => {
                  await (await element(browser, `a[href="${pathname}"]`)).click()
                  await expect(await element(browser, '#caller')).toHaveText('Caller: ' + caller)
                  if (kind === 'runtime-shell') {
                    await expect(await element(browser, '#prefetch-fallback')).toHaveText(
                      'Waiting for prefetch'
                    )
                  } else {
                    await expect(await element(browser, '#prefetch-content')).toHaveText(
                      'Prefetch content'
                    )
                  }
                  await expect(await element(browser, '#navigation-fallback')).toHaveText(
                    'Waiting for navigation'
                  )
                },
                { includes: 'Navigation content' }
              )
            }

            expect(await browser.evaluate('window.__beforeNavigation')).toBe(true)
            await expect(await element(browser, '#caller')).toHaveText('Caller: ' + caller)
            await expect(await element(browser, '#prefetch-content')).toHaveText('Prefetch content')
            await expect(await element(browser, '#navigation-content')).toHaveText(
              'Navigation content'
            )
          } finally {
            await browser.clearCookies()
          }
        }
      }
    )
  }
)

// Ported from test/development/app-dir/server-components-hmr-cache/server-components-hmr-cache.test.ts
import { AsyncResource } from 'node:async_hooks'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { elementText, expectText, retryRead } from '../element.util.ts'

const isCacheComponentsEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

test.describe('server-components-hmr-cache', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/server-components-hmr-cache/server-components-hmr-cache.test.ts',
    setup: { patchFileDelay: 1000 },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let cliOutputLength: number

  const getLoggedAfterValue = async (browser: Browser) => {
    // A previous test's after() can finish after this page has started loading.
    // Match the render shown in the browser, not the first log in the window.
    const renderValue = await elementText(browser, '#value')
    const match = (await next.get<string>('cliOutput'))
      .slice(cliOutputLength)
      .split('\n')
      .find((line) => line.includes(`(render: ${renderValue})`))
      ?.match(/After: (\d\.\d+)/)

    if (!match) {
      throw new Error(`No logs from after() for render ${renderValue}`)
    }
    return match[1]
  }

  // Edge runtime is not supported with Cache Components.
  const runtimes = isCacheComponentsEnabled ? ['node'] : ['edge', 'node']

  test.beforeEach(async () => {
    cliOutputLength = (await next.get<string>('cliOutput')).length
  })

  for (const runtime of runtimes) {
    test.describe(`${runtime} runtime`, () => {
      test('should use cached fetch calls for fast refresh requests', async ({ browser }) => {
        await openPage(browser, next, `/${runtime}`)
        const valueBeforePatch = await elementText(browser, '#value')

        await next.patchFile(
          'components/shared-page.tsx',
          (content) => content!.replace('foo', 'bar'),
          AsyncResource.bind(async () => {
            await expectText(browser, '#content', 'bar', 5000)

            const valueAfterPatch = await elementText(browser, '#value')
            expect(valueBeforePatch).toEqual(valueAfterPatch)
          })
        )
      })

      test('should not use cached fetch calls for intentional refresh requests', async ({
        browser,
      }) => {
        await openPage(browser, next, `/${runtime}`)
        const valueBeforeRefresh = await elementText(browser, '#value')
        await browser.locator('button').first().click()
        await waitForIdleNetwork()

        await expect(async () => {
          const valueAfterRefresh = await elementText(browser, '#value')
          expect(valueBeforeRefresh).not.toEqual(valueAfterRefresh)
          // TODO: remove custom duration in case we increase the default.
        }).toPass({ timeout: 5000 })
      })

      test.describe('in after()', () => {
        test('should use cached fetch calls for fast refresh requests', async ({ browser }) => {
          await openPage(browser, next, `/${runtime}`)
          const valueBeforePatch = await retryRead(() => getLoggedAfterValue(browser))
          cliOutputLength = (await next.get<string>('cliOutput')).length

          await next.patchFile(
            'components/shared-page.tsx',
            (content) => content!.replace('foo', 'bar'),
            AsyncResource.bind(async () => {
              await expectText(browser, '#content', 'bar', 5000)

              const valueAfterPatch = await retryRead(() => getLoggedAfterValue(browser))
              expect(valueBeforePatch).toEqual(valueAfterPatch)
            })
          )
        })

        test('should not use cached fetch calls for intentional refresh requests', async ({
          browser,
        }) => {
          await openPage(browser, next, `/${runtime}`)
          const valueBeforeRefresh = await retryRead(() => getLoggedAfterValue(browser))
          cliOutputLength = (await next.get<string>('cliOutput')).length

          await browser.locator('button').first().click()
          await waitForIdleNetwork()

          await expect(async () => {
            const valueAfterRefresh = await getLoggedAfterValue(browser)
            expect(valueBeforeRefresh).not.toEqual(valueAfterRefresh)
            // TODO: remove custom duration in case we increase the default.
          }).toPass({ timeout: 5000 })
        })
      })
    })
  }

  test('should support reading from an infinite streaming fetch', async ({ browser }) => {
    await openPage(browser, next, '/infinite-stream')
    const text = await elementText(browser, 'p')
    expect(text).toBe('data: chunk-1')

    // The fetch is aborted after reading the first chunk, which is intentional,
    // so we shouldn't warn about failing to cache it.
    expect((await next.get<string>('cliOutput')).slice(cliOutputLength)).not.toContain(
      'Failed to set fetch cache'
    )
  })
})

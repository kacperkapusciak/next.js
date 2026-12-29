// Ported from test/development/app-dir/server-components-hmr-cache/server-components-hmr-cache-disabled.test.ts
import { AsyncResource } from 'node:async_hooks'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { elementText, expectText, retryRead } from '../element.util.ts'

const isCacheComponentsEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

test.describe('server-components-hmr-cache', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/server-components-hmr-cache/server-components-hmr-cache-disabled.test.ts',
    setup: { patchFileDelay: 1000 },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const loggedAfterValueRegexp = /After: (\d\.\d+)/
  let cliOutputLength: number

  const getLoggedAfterValue = async () => {
    const match = (await next.get<string>('cliOutput'))
      .slice(cliOutputLength)
      .match(loggedAfterValueRegexp)

    if (!match) {
      throw new Error('No logs from after() found')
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
      test.describe('with experimental.serverComponentsHmrCache disabled', () => {
        test.beforeAll(async () => {
          // Next.js can log Ready before it starts watching next.config.js.
          await fetch(`${next.url}/${runtime}`).then((res) => res.text())
          await next.patchFile('next.config.js', (content) =>
            content!.replace(
              '// serverComponentsHmrCache: false,',
              'serverComponentsHmrCache: false,'
            )
          )
        })

        test.afterAll(async () => {
          await next.patchFile('next.config.js', (content) =>
            content!.replace(
              'serverComponentsHmrCache: false,',
              '// serverComponentsHmrCache: false,'
            )
          )
        })

        test('should not use cached fetch calls for fast refresh requests', async ({ browser }) => {
          await openPage(browser, next, `/${runtime}`)
          const valueBeforePatch = await elementText(browser, '#value')

          await next.patchFile(
            'components/shared-page.tsx',
            (content) => content!.replace('foo', 'bar'),
            AsyncResource.bind(async () => {
              await expectText(browser, '#content', 'bar', 5000)

              const valueAfterPatch = await elementText(browser, '#value')
              expect(valueBeforePatch).not.toEqual(valueAfterPatch)
            })
          )
        })

        test.describe('in after()', () => {
          test.beforeEach(async () => {
            cliOutputLength = (await next.get<string>('cliOutput')).length
          })

          test('should not use cached fetch calls for fast refresh requests', async ({
            browser,
          }) => {
            await openPage(browser, next, `/${runtime}`)
            const valueBeforePatch = await retryRead(getLoggedAfterValue)
            cliOutputLength = (await next.get<string>('cliOutput')).length

            await next.patchFile(
              'components/shared-page.tsx',
              (content) => content!.replace('foo', 'bar'),
              AsyncResource.bind(async () => {
                await expectText(browser, '#content', 'bar', 5000)

                const valueAfterPatch = await retryRead(getLoggedAfterValue)
                expect(valueBeforePatch).not.toEqual(valueAfterPatch)
              })
            )
          })
        })
      })
    })
  }
})

// Ported from test/development/app-dir/server-components-hmr-cache/server-components-hmr-cache-zero-memory.test.ts
import { AsyncResource } from 'node:async_hooks'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { elementText, expectText } from '../element.util.ts'

const isCacheComponentsEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

test.describe('server-components-hmr-cache', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/server-components-hmr-cache/server-components-hmr-cache-zero-memory.test.ts',
    setup: { patchFileDelay: 1000 },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Edge runtime is not supported with Cache Components.
  const runtimes = isCacheComponentsEnabled ? ['node'] : ['edge', 'node']

  for (const runtime of runtimes) {
    test.describe(`${runtime} runtime`, () => {
      test.describe('with cacheMaxMemorySize set to 0', () => {
        test.beforeAll(async () => {
          // Next.js can log Ready before it starts watching next.config.js.
          await fetch(`${next.url}/${runtime}`).then((res) => res.text())
          await next.patchFile('next.config.js', (content) =>
            content!.replace('// cacheMaxMemorySize: 0,', 'cacheMaxMemorySize: 0,')
          )
        })

        test.afterAll(async () => {
          await next.patchFile('next.config.js', (content) =>
            content!.replace('cacheMaxMemorySize: 0,', '// cacheMaxMemorySize: 0,')
          )
        })

        test('should not warn about "Single item size exceeds maxSize"', async ({ browser }) => {
          const initialOutputLength = (await next.get<string>('cliOutput')).length
          await openPage(browser, next, `/${runtime}`)
          await elementText(browser, '#value')

          await next.patchFile(
            'components/shared-page.tsx',
            (content) => content!.replace('foo', 'bar'),
            AsyncResource.bind(async () => {
              await expectText(browser, '#content', 'bar', 5000)

              // Verify the warning does not appear
              const newOutput = (await next.get<string>('cliOutput')).slice(initialOutputLength)
              expect(newOutput).not.toContain('Single item size exceeds maxSize')
            })
          )
        })

        test('should still use cached fetch calls for fast refresh requests', async ({
          browser,
        }) => {
          await openPage(browser, next, `/${runtime}`)
          const valueBeforePatch = await elementText(browser, '#value')

          await next.patchFile(
            'components/shared-page.tsx',
            (content) => content!.replace('foo', 'bar'),
            AsyncResource.bind(async () => {
              await expectText(browser, '#content', 'bar', 5000)

              // HMR cache should still work even with cacheMaxMemorySize: 0
              const valueAfterPatch = await elementText(browser, '#value')
              expect(valueBeforePatch).toEqual(valueAfterPatch)
            })
          )
        })
      })
    })
  }
})

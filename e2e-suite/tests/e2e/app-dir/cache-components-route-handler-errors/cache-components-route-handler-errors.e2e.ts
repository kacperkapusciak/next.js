// Ported from test/e2e/app-dir/cache-components-route-handler-errors/cache-components-route-handler-errors.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

test.describe('cache-components-route-handler-errors', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/cache-components-route-handler-errors/cache-components-route-handler-errors.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test("should error when route handlers use segment configs that aren't supported by cacheComponents", async ({
    browser,
  }) => {
    if (isNextDev) {
      await next.call('start')

      // Test the first route handler with "dynamic" config
      await openPage(browser, next, '/route-with-dynamic')
      await overlay(browser).waitForRedbox()
      const redbox = {
        description: await overlay(browser).getRedboxDescription(),
        source: await overlay(browser).getRedboxSource(),
      }

      if (isTurbopack) {
        await expectInlineSnapshot(
          redbox.description,
          `"Route segment config "dynamic" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components"`
        )
      } else {
        await expectInlineSnapshot(
          redbox.description,
          `"  x Route segment config "dynamic" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components"`
        )
      }
      expect(redbox.source).toContain(
        '"dynamic" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )
      // Both invalid exports should be reported without fixing one first.
      expect(await next.get<string>('cliOutput')).toContain(
        '"runtime" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )
    } else {
      const startError = await next.call('start').then(
        () => undefined,
        (error: Error) => error
      )
      expect(startError).toBeDefined()
      const cliOutput = await next.get<string>('cliOutput')

      // In build mode, check every incompatible export, including both in one handler.
      expect(cliOutput).toContain('./app/route-with-dynamic/route.ts')
      expect(cliOutput).toContain(
        '"runtime" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )
      expect(cliOutput).toContain(
        '"dynamic" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )

      expect(cliOutput).toContain('./app/route-with-revalidate/route.ts')
      expect(cliOutput).toContain(
        '"revalidate" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )

      expect(cliOutput).toContain('./app/route-with-fetchcache/route.ts')
      expect(cliOutput).toContain(
        '"fetchCache" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )
    }
  })
})

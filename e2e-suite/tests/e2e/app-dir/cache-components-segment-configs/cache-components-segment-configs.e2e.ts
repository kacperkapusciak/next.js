// Ported from test/e2e/app-dir/cache-components-segment-configs/cache-components-segment-configs.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

const source =
  'test/e2e/app-dir/cache-components-segment-configs/cache-components-segment-configs.test.ts'

test.describe('cache-components-segment-configs', () => {
  const next = createNextApp({
    source,
    setup: { files: fileRef('fixtures/default'), skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test("it should error when using segment configs that aren't supported by cacheComponents", async ({
    browser,
  }) => {
    if (isNextDev) {
      await next.call('start')

      await openPage(browser, next, '/revalidate')
      await overlay(browser).waitForRedbox()
      const redbox = {
        description: await overlay(browser).getRedboxDescription(),
        source: await overlay(browser).getRedboxSource(),
      }

      if (isTurbopack) {
        await expectInlineSnapshot(
          redbox.description,
          `"Route segment config "revalidate" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components"`
        )
      } else {
        await expectInlineSnapshot(
          redbox.description,
          `"  x Route segment config "revalidate" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components"`
        )
      }
      expect(redbox.source).toContain(
        '"revalidate" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )
      return
    }

    // The build is expected to fail.
    const startError = await next.call('start').then(
      () => undefined,
      (error: Error) => error
    )
    expect(startError).toBeDefined()

    expect(await next.get<string>('cliOutput')).toContain('./app/dynamic-params/[slug]/page.tsx')
    expect(await next.get<string>('cliOutput')).toContain(
      '"dynamicParams" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
    )
    expect(await next.get<string>('cliOutput')).toContain('./app/dynamic/nested/page.tsx')
    expect(await next.get<string>('cliOutput')).toContain('./app/dynamic/page.tsx')
    expect(await next.get<string>('cliOutput')).toContain(
      '"dynamic" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
    )

    expect(await next.get<string>('cliOutput')).toContain('./app/fetch-cache/page.tsx')
    expect(await next.get<string>('cliOutput')).toContain(
      '"fetchCache" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
    )

    expect(await next.get<string>('cliOutput')).toContain('./app/revalidate/page.tsx')
    expect(await next.get<string>('cliOutput')).toContain(
      '"revalidate" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
    )

    // The remaining fixtures opt into `export const runtime = 'edge'` (the
    // `runtime` page and the metadata convention files, which compile to
    // route handlers and accept the same route segment configs). `next build`
    // prints only the first five webpack errors and appends the edge
    // compiler's errors last, so the five Node-runtime page errors above fill
    // that limit and these edge-runtime errors are truncated from webpack's
    // output. They're only asserted under Turbopack, which reports every
    // build error.
    if (isTurbopack) {
      expect(await next.get<string>('cliOutput')).toContain('./app/runtime/page.tsx')

      expect(await next.get<string>('cliOutput')).toContain('./app/metadata/icon.tsx')
      expect(await next.get<string>('cliOutput')).toContain('./app/metadata/apple-icon.tsx')
      expect(await next.get<string>('cliOutput')).toContain('./app/metadata/opengraph-image.tsx')
      expect(await next.get<string>('cliOutput')).toContain('./app/metadata/twitter-image.tsx')
      expect(await next.get<string>('cliOutput')).toContain('./app/metadata/sitemap.ts')

      // Emitted once for each fixture that exports `runtime`:
      // `runtime/page.tsx`, `multiple/page.tsx`, and the five `metadata/*`
      // convention files.
      expect(
        (await next.get<string>('cliOutput')).split(
          '"runtime" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
        ).length - 1
      ).toBe(7)
    }
  })
})

test.describe('cache-components-segment-configs layout propagation', () => {
  const next = createNextApp({
    source,
    setup: {
      files: fileRef('fixtures/default'),
      // The root layout exports `runtime`, so the "runtime" segment config
      // propagates to each page that uses it.
      overrideFiles: {
        'app/layout.tsx': fileRef('fixtures/layout-runtime/app/layout.tsx'),
      },
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should propagate configurations from layouts to pages', async ({ browser }) => {
    if (isNextDev) {
      await next.call('start')

      await openPage(browser, next, '/revalidate')
      await overlay(browser).waitForRedbox()
      const redbox = {
        description: await overlay(browser).getRedboxDescription(),
        source: await overlay(browser).getRedboxSource(),
      }

      if (isTurbopack) {
        // The page-level error is shown first in the redbox, but
        // the layout error is also present in the CLI output.
        await expectInlineSnapshot(
          redbox.description,
          `"Route segment config "revalidate" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components"`
        )
      } else {
        await expectInlineSnapshot(
          redbox.description,
          `"  x Route segment config "runtime" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components"`
        )
      }
      expect(redbox.source).toContain(
        'is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )
      // Verify that the "runtime" error from the layout propagation
      // is present in the CLI output even if it's not the first error
      // shown in the redbox.
      expect(await next.get<string>('cliOutput')).toContain(
        '"runtime" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )
      return
    }

    // The build is expected to fail.
    const startError = await next.call('start').then(
      () => undefined,
      (error: Error) => error
    )
    expect(startError).toBeDefined()

    await expect(async () => {
      expect(await next.get<string>('cliOutput')).toContain(
        '"runtime" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )

      // the stack trace is different between turbopack/webpack
      if (isTurbopack) {
        expectLinesToAppearTogether(await next.get<string>('cliOutput'), ['./app/layout.tsx:1:14'])
      } else {
        expectLinesToAppearTogether(await next.get<string>('cliOutput'), [
          'Import trace for requested module:',
          './app/fetch-cache/page.tsx',
          './app/layout.tsx',
        ])
      }
    }).toPass({ timeout: 3_000 })
  })
})

function expectLinesToAppearTogether(output: string, lines: string[]) {
  const escapedLines = lines.map((line) => line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(escapedLines.join('\\s*'), 's')
  expect(output).toMatch(pattern)
}

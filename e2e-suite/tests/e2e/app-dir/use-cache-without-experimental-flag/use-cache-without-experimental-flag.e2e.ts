// Ported from test/e2e/app-dir/use-cache-without-experimental-flag/use-cache-without-experimental-flag.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

const isRspack = Boolean(process.env.NEXT_RSPACK)

const nextConfigWithUseCache = {
  experimental: { useCache: true },
}

test.describe('use-cache-without-experimental-flag', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/use-cache-without-experimental-flag/use-cache-without-experimental-flag.test.ts',
    setup: {
      skipStart: !isNextDev,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!isNextDev) {
    test('should fail the build with an error', async () => {
      expect(
        await next.call('start').then(
          () => 'started',
          () => 'failed'
        )
      ).toBe('failed')
      const buildOutput = getBuildOutput(await next.get<string>('cliOutput'))

      if (isNextDeploy) {
        expect(await next.get<string>('cliOutput')).toContain(
          'To use "use cache", please enable the feature flag `cacheComponents` in your Next.js config.'
        )
        expect(await next.get<string>('cliOutput')).toContain(
          'Read more: https://nextjs.org/docs/app/api-reference/directives/use-cache#usage'
        )
        expect(await next.get<string>('cliOutput')).toContain('./app/page.tsx')
        expect(await next.get<string>('cliOutput')).toContain("'use cache'")
      } else if (isTurbopack) {
        expect(buildOutput).toContain(
          'To use "use cache", please enable the feature flag `cacheComponents` in your Next.js config.'
        )
        expect(buildOutput).toContain(
          'Read more: https://nextjs.org/docs/app/api-reference/directives/use-cache#usage'
        )
        expect(buildOutput).toContain('Ecmascript file had an error')
        expect(buildOutput).toContain('./app/page.tsx:1:1')
        expect(buildOutput).toContain("> 1 | 'use cache'")
        // The stack of a build error holds framework frames only, printed
        // unsourcemapped since the build process has no source maps.
        expect(buildOutput).toContain('at printBuildErrors (<next-internal>)')
      } else if (isRspack) {
        await expectInlineSnapshot(
          buildOutput,
          `
         "
         ./app/page.tsx
           ╰─▶   × Error:   x To use "use cache", please enable the feature flag \`cacheComponents\` in your Next.js config.
                 │   |
                 │   | Read more: https://nextjs.org/docs/app/api-reference/directives/use-cache#usage
                 │
                 │    ,-[1:1]
                 │  1 | 'use cache'
                 │    : ^^^^^^^^^^^
                 │  2 |
                 │  3 | export default async function Page() {
                 │  4 |   return <p>hello world</p>
                 │    \`----
                 │
               
         Import trace for requested module:
         ./app/page.tsx


         > Build failed because of Rspack errors
         "
        `
        )
      } else {
        await expectInlineSnapshot(
          buildOutput,
          `
         "
         ./app/page.tsx
         Error:   x To use "use cache", please enable the feature flag \`cacheComponents\` in your Next.js config.
           |
           | Read more: https://nextjs.org/docs/app/api-reference/directives/use-cache#usage

            ,-[1:1]
          1 | 'use cache'
            : ^^^^^^^^^^^
          2 | 
          3 | export default async function Page() {
          4 |   return <p>hello world</p>
            \`----

         Import trace for requested module:
         ./app/page.tsx


         > Build failed because of webpack errors
         "
        `
        )
      }
    })
  } else {
    test('should show a build error', async ({ browser }) => {
      await openPage(browser, next, '/')

      await overlay(browser).waitForRedbox()

      const errorDescription = await overlay(browser).getRedboxDescription()
      const errorSource = await overlay(browser).getRedboxSource()

      if (isTurbopack) {
        await expectInlineSnapshot(
          errorDescription,
          `"To use "use cache", please enable the feature flag \`cacheComponents\` in your Next.js config."`
        )
      } else if (isRspack) {
        await expectInlineSnapshot(
          errorDescription,
          `"  ╰─▶   × Error:   x To use "use cache", please enable the feature flag \`cacheComponents\` in your Next.js config."`
        )
      } else {
        await expectInlineSnapshot(
          errorDescription,
          `"  x To use "use cache", please enable the feature flag \`cacheComponents\` in your Next.js config."`
        )
      }

      if (isTurbopack) {
        expect(errorSource).toContain('./app/page.tsx (1:1)')
        expect(errorSource).toContain(
          'To use "use cache", please enable the feature flag `cacheComponents` in your Next.js config.'
        )
        expect(errorSource).toContain(
          'Read more: https://nextjs.org/docs/app/api-reference/directives/use-cache#usage'
        )
        expect(errorSource).toContain("> 1 | 'use cache'")
        expect(errorSource).toContain('Ecmascript file had an error')
      } else if (isRspack) {
        await expectInlineSnapshot(
          errorSource,
          `
         "./app/page.tsx
           ╰─▶   × Error:   x To use "use cache", please enable the feature flag \`cacheComponents\` in your Next.js config.
                 │   |
                 │   | Read more: https://nextjs.org/docs/app/api-reference/directives/use-cache#usage
                 │
                 │    ,-[1:1]
                 │  1 | 'use cache'
                 │    : ^^^^^^^^^^^
                 │  2 |
                 │  3 | export default async function Page() {
                 │  4 |   return <p>hello world</p>
                 │    \`----
                 │"
        `
        )
      } else {
        await expectInlineSnapshot(
          errorSource,
          `
         "./app/page.tsx
         Error:   x To use "use cache", please enable the feature flag \`cacheComponents\` in your Next.js config.
           |
           | Read more: https://nextjs.org/docs/app/api-reference/directives/use-cache#usage

            ,-[1:1]
          1 | 'use cache'
            : ^^^^^^^^^^^
          2 | 
          3 | export default async function Page() {
          4 |   return <p>hello world</p>
            \`----"
        `
        )
      }
    })

    test('should recover from the build error if useCache flag is set', async ({ browser }) => {
      await openPage(browser, next, '/')

      await overlay(browser).waitForRedbox()

      // The dev client recovers from the build error by reloading the page
      // after the server restarts, and that reload only commits once the
      // restarted server has compiled the page. Until then, the old document is
      // still around, and reading from it can block on the pending reload and
      // then fail when the reload tears it down. So we mark the old document,
      // and wait for the reload to replace it before asserting on the content.
      await browser.evaluate('window.__BUILD_ERROR_DOCUMENT = true')

      await next.patchFile(
        'next.config.js',
        `module.exports = ${JSON.stringify(nextConfigWithUseCache)}`,
        async () => {
          await expect
            .poll(() => browser.evaluate('!window.__BUILD_ERROR_DOCUMENT'), { timeout: 60_000 })
            .toBe(true)

          await browser.locator('p').first().waitFor({ timeout: 5_000 })
          await expect(browser.locator('p').first()).toHaveText('hello world', { timeout: 3_000 })
          await overlay(browser).waitForNoRedbox()
        }
      )
    })
  }
})

function getBuildOutput(cliOutput: string): string {
  const lines: string[] = []
  let skipLines = true

  for (const line of cliOutput.split('\n')) {
    if (!skipLines) {
      if (line.includes('at turbopackBuild')) {
        break
      }

      lines.push(
        // Framework frames are intentionally printed unsourcemapped (the build
        // process has no source maps); their install-specific paths are not
        // stable.
        stripAnsi(line).replace(
          /(at (?:async )?[\w$.]+) \([^)]*node_modules\/next\/dist[^)]*\)/,
          '$1 (<next-internal>)'
        )
      )
    } else if (line.includes('Build error occurred') || line.includes('Failed to compile')) {
      skipLines = false
    }
  }

  return lines.join('\n')
}

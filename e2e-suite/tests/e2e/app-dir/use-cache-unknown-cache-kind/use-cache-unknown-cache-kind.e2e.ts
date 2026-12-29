// Ported from test/e2e/app-dir/use-cache-unknown-cache-kind/use-cache-unknown-cache-kind.test.ts
// Sandbox: fresh webpack
import { stripVTControlCharacters } from 'node:util'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { createSandbox, expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'
import { readText, retry } from '../../element-reads.util.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('use-cache-unknown-cache-kind', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-unknown-cache-kind/use-cache-unknown-cache-kind.test.ts',
    setup: { skipStart: !isNextDev },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!isNextDev) {
    test('should fail the build with an error', { timeout: 240_000 }, async () => {
      const outcome = await next.call('start').then(
        () => 'started',
        () => 'failed'
      )
      expect(outcome).toBe('failed')
      const buildOutput = getBuildOutput(await next.get<string>('cliOutput'))

      if (isNextDeploy) {
        expect(await next.get<string>('cliOutput')).toContain(
          'Unknown cache kind "custom". Please configure a cache handler for this kind in the `cacheHandlers` object in your Next.js config.'
        )
        expect(await next.get<string>('cliOutput')).toContain('./app/page.tsx')
        expect(await next.get<string>('cliOutput')).toContain("'use cache: custom'")
      } else if (isTurbopack) {
        await expectInlineSnapshot(
          buildOutput,
          `
         "Error: Turbopack build failed with 1 error:
         ./app/page.tsx:1:1
         Error: Unknown cache kind "custom". Please configure a cache handler for this kind in the \`cacheHandlers\` object in your Next.js config.
         > 1 | 'use cache: custom'
             | ^^^^^^^^^^^^^^^^^^^
           2 |
           3 | export default async function Page() {
           4 |   return <p>hello world</p>

         Ecmascript file had an error


             at printBuildErrors (<next-internal>)"
        `
        )
      } else if (isRspack) {
        await expectInlineSnapshot(
          buildOutput,
          `
         "
         ./app/page.tsx
           ╰─▶   × Error:   x Unknown cache kind "custom". Please configure a cache handler for this kind in the \`cacheHandlers\` object in your Next.js config.
                 │
                 │    ,-[1:1]
                 │  1 | 'use cache: custom'
                 │    : ^^^^^^^^^^^^^^^^^^^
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
         Error:   x Unknown cache kind "custom". Please configure a cache handler for this kind in the \`cacheHandlers\` object in your Next.js config.

            ,-[1:1]
          1 | 'use cache: custom'
            : ^^^^^^^^^^^^^^^^^^^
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

    test('should not fail the build for default cache kinds', async () => {
      expect(await next.get<string>('cliOutput')).not.toContain('Unknown cache kind "remote"')
    })
  } else {
    test('should not show an error for default cache kinds', async ({ browser }) => {
      await using sandbox = await createSandbox(browser, next, undefined, '/remote')
      await overlay(browser).waitForNoRedbox()
    })

    test('should show a build error', async ({ browser }) => {
      await using sandbox = await createSandbox(browser, next, undefined, '/')

      await overlay(browser).waitForRedbox()

      const errorDescription = await overlay(browser).getRedboxDescription()
      const errorSource = await overlay(browser).getRedboxSource()

      if (isTurbopack) {
        await expectInlineSnapshot(
          errorDescription,
          `"Unknown cache kind "custom". Please configure a cache handler for this kind in the \`cacheHandlers\` object in your Next.js config."`
        )
      } else if (isRspack) {
        await expectInlineSnapshot(
          errorDescription,
          `"  ╰─▶   × Error:   x Unknown cache kind "custom". Please configure a cache handler for this kind in the \`cacheHandlers\` object in your Next.js config."`
        )
      } else {
        await expectInlineSnapshot(
          errorDescription,
          `"  x Unknown cache kind "custom". Please configure a cache handler for this kind in the \`cacheHandlers\` object in your Next.js config."`
        )
      }

      if (isTurbopack) {
        await expectInlineSnapshot(
          errorSource,
          `
         "./app/page.tsx (1:1)
         Error: Unknown cache kind "custom". Please configure a cache handler for this kind in the \`cacheHandlers\` object in your Next.js config.
         > 1 | 'use cache: custom'
             | ^^^^^^^^^^^^^^^^^^^
           2 |
           3 | export default async function Page() {
           4 |   return <p>hello world</p>

         Ecmascript file had an error"
        `
        )
      } else if (isRspack) {
        await expectInlineSnapshot(
          errorSource,
          `
         "./app/page.tsx
           ╰─▶   × Error:   x Unknown cache kind "custom". Please configure a cache handler for this kind in the \`cacheHandlers\` object in your Next.js config.
                 │
                 │    ,-[1:1]
                 │  1 | 'use cache: custom'
                 │    : ^^^^^^^^^^^^^^^^^^^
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
         Error:   x Unknown cache kind "custom". Please configure a cache handler for this kind in the \`cacheHandlers\` object in your Next.js config.

            ,-[1:1]
          1 | 'use cache: custom'
            : ^^^^^^^^^^^^^^^^^^^
          2 | 
          3 | export default async function Page() {
          4 |   return <p>hello world</p>
            \`----"
        `
        )
      }
    })

    test('should recover from the build error if the cache handler is defined', async ({
      browser,
    }) => {
      await using sandbox = await createSandbox(browser, next, undefined, '/')
      const { session } = sandbox

      await overlay(browser).waitForRedbox()

      await session.patch(
        'next.config.js',
        `module.exports = {
          cacheComponents: true,
          cacheHandlers: {
            custom: require.resolve(
              'next/dist/server/lib/cache-handlers/default.external'
            ),
          },
        }`
      )

      await retry(async () => {
        expect(await readText(browser, 'p')).toBe('hello world')
        await overlay(browser).waitForNoRedbox()
        // `retry()` let its last try finish: 5 s for the element, then 5 s without an overlay.
      }, 13_000)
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
        stripVTControlCharacters(line).replace(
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

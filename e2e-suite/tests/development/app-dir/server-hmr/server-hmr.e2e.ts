// Ported from test/development/app-dir/server-hmr/server-hmr.test.ts
// Sandbox: fresh
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'
import { elementText, expectText } from '../element.util.ts'

// Server HMR is a Turbopack-only feature
test.describe('server-hmr', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source: 'test/development/app-dir/server-hmr/server-hmr.test.ts',
    setup: { env: { NEXT_TEST_SERVER_HMR_DIFFING: '1' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('module preservation', () => {
    test('does not evaluate a changed server module until the next request', async ({
      browser,
    }) => {
      await openPage(browser, next, '/lazy-rebuild')
      await expectText(browser, '#value', 'initial')

      await browser.evaluate(() => {
        const originalFetch = window.fetch
        window.fetch = (input, init) => {
          const headers = new Headers(init?.headers)
          if (headers.get('next-hmr-refresh') === '1') {
            // TODO(as-any): pre-existing cast, not yet reviewed
            // eslint-disable-next-line @next/internal/no-as-any
            ;(window as any).__didBlockHmrRequest = true
            return new Promise(() => {})
          }
          return originalFetch(input, init)
        }
        return null
      })

      const evaluationMarker = 'lazy-rebuild-probe evaluated'
      const outputLengthBeforePatch = (await next.get<string>('cliOutput')).length

      await next.patchFile('app/lazy-rebuild/probe.js', (content) =>
        content!.replace("export const value = 'initial'", "export const value = 'updated'")
      )

      await expect(async () => {
        expect(
          // TODO(as-any): pre-existing cast, not yet reviewed
          // eslint-disable-next-line @next/internal/no-as-any
          await browser.evaluate(() => (window as any).__didBlockHmrRequest)
        ).toBe(true)
      }).toPass({ timeout: 3_000 })
      expect((await next.get<string>('cliOutput')).slice(outputLengthBeforePatch)).not.toContain(
        evaluationMarker
      )

      const response = await fetch(next.url + '/lazy-rebuild')
      expect(await response.text()).toContain('updated')
      await expect(async () => {
        expect((await next.get<string>('cliOutput')).slice(outputLengthBeforePatch)).toContain(
          evaluationMarker
        )
      }).toPass({ timeout: 3_000 })
    })

    test('only evaluates the last visited page when a shared module changes', async ({
      browser,
    }) => {
      // With an option set, every `openPage` replaces the tab, as the source's `loadPage` did.
      const recordLogs = true
      await openPage(browser, next, '/lazy-pages/0', { recordLogs })
      for (let page = 1; page < 3; page++) {
        await openPage(browser, next, `/lazy-pages/${page}`, { waitHydration: false })
      }
      expect(await elementText(browser, '#value')).toBe('2: rev-0')

      const outputLengthBeforePatch = (await next.get<string>('cliOutput')).length
      await next.patchFile('app/lazy-pages/shared.ts', (content) =>
        content!.replace("export const revision = 'rev-0'", "export const revision = 'rev-1'")
      )

      await expectText(browser, '#value', '2: rev-1')
      await setTimeout(1000)

      const outputAfterPatch = (await next.get<string>('cliOutput')).slice(outputLengthBeforePatch)
      const evaluatedPages = Array.from(
        outputAfterPatch.matchAll(/lazy-server-hmr-page-(\d+) evaluated/g),
        (match) => Number(match[1])
      )
      expect(new Set(evaluatedPages)).toEqual(new Set([2]))
      const diffedPages = Array.from(
        outputAfterPatch.matchAll(/Diffing server HMR entry lazy-pages\/(\d+)\/page/g),
        (match) => Number(match[1])
      )
      expect(new Set(diffedPages)).toEqual(new Set([2]))
    })

    test('does not re-evaluate an unmodified module when page module changes', async ({
      browser,
    }) => {
      await openPage(browser, next, '/module-preservation')

      // Wait for initial render with module timestamp
      await expect(async () => {
        const text = await elementText(browser, '#module-eval-time')
        expect(text).toMatch(/Module Evaluated At: \d+/)
      }).toPass({ timeout: 3_000 })

      // Capture the initial module evaluation timestamp
      const initialModuleEvalTime = await elementText(browser, '#module-eval-time')

      // Make a change to the page that doesn't affect the unmodified module
      await next.patchFile('app/module-preservation/page.tsx', (content) =>
        content!.replace('hello world', 'hello universe')
      )

      // Wait for HMR to apply and verify the page updated
      await expectText(browser, '#greeting', 'hello universe')

      // The unmodified module should NOT have been re-evaluated (same timestamp)
      const newModuleEvalTime = await elementText(browser, '#module-eval-time')
      expect(newModuleEvalTime).toBe(initialModuleEvalTime)
    })

    test('does not re-evaluate an unmodified module after recovering from a compile error', async ({
      browser,
    }) => {
      const pagePath = 'app/module-preservation/page.tsx'
      const originalPage = await next.call<string>('readFile', pagePath)
      await openPage(browser, next, '/module-preservation')

      await expect(async () => {
        const text = await elementText(browser, '#module-eval-time')
        expect(text).toMatch(/Module Evaluated At: \d+/)
      }).toPass({ timeout: 3_000 })

      const initialModuleEvalTime = await elementText(browser, '#module-eval-time')

      // Remove the closing function brace to trigger a server compile error.
      await next.patchFile(pagePath, originalPage.replace(/\n}\s*$/, ''))

      try {
        await expectRedbox(
          browser,
          `
           {
             "description": "Expected '}', got '<eof>'",
             "environmentLabel": null,
             "label": "Build Error",
             "source": "./app/module-preservation/page.tsx (12:4)\n           Error: Expected '}', got '<eof>'\n           > 12 |   )\n                |    ^",
             "stack": [],
           }
          `
        )

        await next.patchFile(
          pagePath,
          originalPage.replace(/<p id="greeting">.*?<\/p>/, '<p id="greeting">hello recovered</p>')
        )

        await expectText(browser, '#greeting', 'hello recovered')

        // A full server module cache clear would re-evaluate the unchanged
        // dependency and change this timestamp.
        const newModuleEvalTime = await elementText(browser, '#module-eval-time')
        expect(newModuleEvalTime).toBe(initialModuleEvalTime)
      } finally {
        await next.patchFile(pagePath, originalPage)
      }
    })

    test('re-evaluates a module when the module itself changes', async ({ browser }) => {
      await openPage(browser, next, '/module-preservation')

      // Wait for initial render
      await expect(async () => {
        const text = await elementText(browser, '#module-eval-time')
        expect(text).toMatch(/Module Evaluated At: \d+/)
      }).toPass({ timeout: 3_000 })

      // Capture the initial module evaluation timestamp
      const initialModuleEvalTime = await elementText(browser, '#module-eval-time')

      // Make a change to the module itself to trigger re-evaluation
      await next.patchFile('app/unmodified-module.ts', (content) =>
        content!.replace('_hmrTrigger = 0', '_hmrTrigger = 1')
      )

      // Wait for HMR to apply - the module should be re-evaluated
      // and the timestamp should change
      await expect(async () => {
        // Refresh to trigger re-evaluation of changed modules
        await browser.reload()
        const newModuleEvalTime = await elementText(browser, '#module-eval-time')
        expect(newModuleEvalTime).not.toBe(initialModuleEvalTime)
      }).toPass({ timeout: 3_000 })
    })
  })
})

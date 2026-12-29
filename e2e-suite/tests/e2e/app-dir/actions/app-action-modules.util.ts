// Ported from test/e2e/app-dir/app-action-module-tests.ts
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { isNextDev, isTurbopack, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { expectText, text } from './app-action.util.ts'

export function registerActionModuleTests(next: NextApp) {
  if (isNextDev) {
    test.describe('"use server" export values', () => {
      test('should error when exporting non async functions at build time', async ({ browser }) => {
        const filePath = 'app/server/actions.js'
        const origContent = await next.call<string>('readFile', filePath)

        try {
          await openPage(browser, next, '/server')

          const cnt = await text(browser, 'h1')
          expect(cnt).toBe('0')

          // This can be caught by SWC directly
          await next.patchFile(filePath, origContent + '\n\nexport const foo = 1')

          await overlay(browser).waitForRedbox()
          expect(await overlay(browser).getRedboxSource()).toContain(
            'Only async functions are allowed to be exported in a "use server" file.'
          )
        } finally {
          await next.patchFile(filePath, origContent)
        }
      })
    })

    test.describe('HMR', () => {
      test('should support updating the action', async ({ browser }) => {
        const filePath = 'app/server/actions-3.js'
        const origContent = await next.call<string>('readFile', filePath)

        try {
          await openPage(browser, next, '/server')

          const cnt = await text(browser, '#count')
          expect(cnt).toBe('0')

          await browser.locator('#inc').click()
          await expectText(browser, '#count', '1')

          await next.patchFile(
            filePath,
            origContent.replace('return value + 1', 'return value + 1000')
          )

          await expect(async () => {
            await browser.locator('#inc').click()
            await waitForIdleNetwork()
            const val = Number(await text(browser, '#count'))
            // An unrelated Fast Refresh can reload the page while the test is
            // running, resetting the counter before the updated action runs.
            expect(val).toBeGreaterThanOrEqual(1000)
          }).toPass({ timeout: 10_000 })
        } finally {
          await next.patchFile(filePath, origContent)
        }
      })
    })

    test('should bundle external libraries if they are on the action layer', async () => {
      await fetch(`${next.url}/client`)
      const pageBundle = await fs.readFile(
        join(next.testDir, next.distDir, 'server', 'app', 'client', 'page.js'),
        { encoding: 'utf8' }
      )
      if (isTurbopack) {
        const chunkPaths = pageBundle.matchAll(/R\.c\("([^"]*)"\)/g)
        const reads = [...chunkPaths].map(async (match) => {
          const bundle = await fs.readFile(
            join(next.testDir, next.distDir, ...match[1].split(/[\\/]/g)),
            { encoding: 'utf8' }
          )
          return bundle.includes('node_modules/nanoid/index.js')
        })

        expect(await Promise.all(reads)).toContain(true)
      } else {
        expect(pageBundle).toContain('node_modules/nanoid/index.js')
      }
    })
  }

  test.describe('encryption', () => {
    test('should send encrypted values from the closed over closure', async () => {
      const res = await fetch(`${next.url}/encryption`)
      const html = await res.text()
      expect(html).not.toContain('qwerty123')
      expect(html).not.toContain('some-module-level-encryption-value')
    })

    test('should be able to resolve other server actions and client components', async ({
      browser,
    }) => {
      await openPage(browser, next, '/encryption')
      expect(await text(browser, 'p')).toBe('initial')
      await browser.locator('button').first().click()

      await expectText(browser, 'p', 'hello from client')
    })
  })

  test.describe('server actions render client components', () => {
    test.describe('server component imported action', () => {
      test('should support importing client components from actions', async ({ browser }) => {
        await openPage(browser, next, '/server/action-return-client-component')
        await browser.locator('#trigger-component-load').click()
        expect(await text(browser, '#client-component', 10_000)).toBe('Hello World')
      })
    })

    // Server Component -> Client Component -> Server Action (imported from client component) -> Import Client Component is not not supported yet.
    test.describe('client component imported action', { skip: 'not supported yet' }, () => {
      test('should support importing client components from actions', async ({ browser }) => {
        await openPage(browser, next, '/client/action-return-client-component')
        await browser.locator('#trigger-component-load').click()
        expect(await text(browser, '#client-component', 10_000)).toBe('Hello World')
      })
    })
  })
}

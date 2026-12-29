// Ported from test/development/app-dir/ecmascript-error-title/ecmascript-error-title.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('ecmascript-error-title', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/ecmascript-error-title/ecmascript-error-title.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show the specific SWC error message as title for syntax errors', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('hello world')

    if (next.isTurbopack) {
      await next.patchFile(
        'app/page.tsx',
        outdent`
          export default () => <div/
        `,
        async () => {
          // The redbox description should show the specific SWC error message
          // instead of the generic "Parsing ecmascript source code failed".
          await overlay(browser).waitForRedbox({ waitInMs: 15_000 })
          const description = await overlay(browser).getRedboxDescription()
          expect(description).toBe("Expected '>', got '<eof>'")

          const source = await overlay(browser).getRedboxSource()
          expect(source).toContain("Expected '>', got '<eof>'")
          expect(source).toContain('> 1 | export default () => <div/')
        }
      )
    }
  })

  test('should show the specific SWC error message as title for analysis errors', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('hello world', { timeout: 15_000 })

    if (next.isTurbopack) {
      await next.patchFile(
        'app/page.tsx',
        outdent`
          import { Table } from './table'
          export default function Page() {
            return <Table />
          }
          export function Table() {
            return <p>hello</p>
          }
        `,
        async () => {
          // The redbox description should show the specific SWC error message
          // instead of the generic "Ecmascript file had an error".
          await overlay(browser).waitForRedbox({ waitInMs: 15_000 })
          const description = await overlay(browser).getRedboxDescription()
          expect(description).toBe('the name `Table` is defined multiple times')

          const source = await overlay(browser).getRedboxSource()
          expect(source).toContain('the name `Table` is defined multiple times')
          expect(source).toContain('> 5 | export function Table() {')
        }
      )
    }
  })
})

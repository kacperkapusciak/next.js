// Ported from test/development/typescript-hmr/typescript-hmr.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'

test.describe('TypeScript HMR', () => {
  const next = createNextApp({
    source: 'test/development/typescript-hmr/typescript-hmr.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('delete a page and add it back', () => {
    test('should detect the changes to typescript pages and display it', async ({ browser }) => {
      await openPage(browser, next, '/hello')
      const body = browser.locator('body')
      await body.waitFor({ timeout: 5_000 })
      await expect(body).toHaveText(/Hello World/, { timeout: 3_000 })

      const originalContent = await next.call<string>('readFile', 'pages/hello.tsx')
      const editedContent = originalContent.replace('Hello', 'COOL page')

      if (isTurbopack) {
        await setTimeout(500)
      }

      await next.patchFile('pages/hello.tsx', editedContent)
      await expect(body).toHaveText(/COOL page/, { timeout: 3_000 })

      await next.patchFile('pages/hello.tsx', originalContent)
      await expect(body).toHaveText(/Hello World/, { timeout: 3_000 })
    })
  })

  test('should recover from a type error', { skip: 'old behavior' }, async ({ browser }) => {
    await openPage(browser, next, '/type-error-recover')
    const originalContent = await next.call<string>('readFile', 'pages/type-error-recover.tsx')
    const errContent = originalContent.replace('() =>', '(): boolean =>')
    try {
      await next.patchFile('pages/type-error-recover.tsx', errContent)
      await expect
        .poll(() => overlay(browser).getRedboxHeader(), { timeout: 3_000 })
        .toMatch(/Type 'Element' is not assignable to type 'boolean'/)

      await next.patchFile('pages/type-error-recover.tsx', originalContent)
      await expect
        .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), {
          timeout: 3_000,
        })
        .not.toMatch(/iframe/)
    } finally {
      await next.patchFile('pages/type-error-recover.tsx', originalContent)
    }
  })

  test('should ignore type errors in development', async ({ browser }) => {
    await openPage(browser, next, '/type-error-recover')
    const originalContent = await next.call<string>('readFile', 'pages/type-error-recover.tsx')
    const errContent = originalContent.replace(
      '() => <p>Hello world</p>',
      '(): boolean => <p>hello with error</p>'
    )
    if (isTurbopack) {
      await setTimeout(500)
    }
    try {
      await next.patchFile('pages/type-error-recover.tsx', errContent)
      await expect
        .poll(() => browser.evaluate<string>('document.querySelector("p").innerText'), {
          timeout: 3_000,
        })
        .toMatch(/hello with error/)
    } finally {
      await next.patchFile('pages/type-error-recover.tsx', originalContent)
    }
  })
})

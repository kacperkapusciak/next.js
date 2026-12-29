// Ported from test/development/app-document-remove-hmr/app-document-remove-hmr.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('_app/_document removal HMR', () => {
  const next = createNextApp({
    source: 'test/development/app-document-remove-hmr/app-document-remove-hmr.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should HMR when _app is removed', async ({ browser }) => {
    const indexContent = await next.call<string>('readFile', 'pages/index.js')
    try {
      await openPage(browser, next, '/')

      const html = await browser.evaluate<string>('document.documentElement.innerHTML')
      expect(html).toContain('custom _app')

      const appContent = await next.call<string>('readFile', 'pages/_app.js')
      await next.call('deleteFile', 'pages/_app.js')

      await expect(async () => {
        const html = await browser.evaluate<string>('document.documentElement.innerHTML')
        expect(html).toContain('index page')
        expect(html).not.toContain('custom _app')
      }).toPass({ timeout: 3_000 })

      await next.patchFile(
        'pages/index.js',
        `
        export default function Page() {
          return <p>index page updated</p>
        }
      `
      )

      await expect(async () => {
        const html = await browser.evaluate<string>('document.documentElement.innerHTML')
        expect(html).toContain('index page updated')
        expect(html).not.toContain('custom _app')
      }).toPass({ timeout: 3_000 })

      await next.patchFile('pages/_app.js', appContent)

      await expect(async () => {
        const html = await browser.evaluate<string>('document.documentElement.innerHTML')
        expect(html).toContain('index page updated')
        expect(html).toContain('custom _app')
      }).toPass({ timeout: 3_000 })
    } finally {
      await next.patchFile('pages/index.js', indexContent)
    }
  })

  test('should HMR when _document is removed', async ({ browser }) => {
    const indexContent = await next.call<string>('readFile', 'pages/index.js')
    try {
      await openPage(browser, next, '/')

      const html = await browser.evaluate<string>('document.documentElement.innerHTML')
      expect(html).toContain('custom _document')

      const documentContent = await next.call<string>('readFile', 'pages/_document.js')
      await next.call('deleteFile', 'pages/_document.js')

      await expect(async () => {
        const html = await browser.evaluate<string>('document.documentElement.innerHTML')
        expect(html).toContain('index page')
        expect(html).not.toContain('custom _document')
      }).toPass({ timeout: 3_000 })

      await next.patchFile(
        'pages/index.js',
        `
        export default function Page() {
          return <p>index page updated</p>
        }
      `
      )

      await expect(async () => {
        const html = await browser.evaluate<string>('document.documentElement.innerHTML')
        expect(html).toContain('index page updated')
        expect(html).not.toContain('custom _document')
      }).toPass({ timeout: 3_000 })

      await next.patchFile('pages/_document.js', documentContent)

      await expect(async () => {
        const html = await browser.evaluate<string>('document.documentElement.innerHTML')
        expect(html).toContain('index page updated')
        expect(html).toContain('custom _document')
      }).toPass({ timeout: 3_000 })
    } finally {
      await next.patchFile('pages/index.js', indexContent)
    }
  })
})

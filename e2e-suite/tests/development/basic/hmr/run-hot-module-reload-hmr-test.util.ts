import path from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'
import { readAttribute, render$, retry } from '../../../e2e/element-reads.util.ts'
import { elementText } from '../../app-dir/element.util.ts'
import { bodyText, cliOutput, createHmrApp, type HmrOptions } from './hmr.util.ts'

/** `(await browser.elementByCss(selector)).getComputedCss(property)` */
async function styleOf(browser: Browser, selector: string, property: string) {
  await browser.locator(selector).first().waitFor({ timeout: 5_000 })
  return computedCss(browser, selector, property)
}

const render = async (next: NextApp, pathname: string) => (await fetch(next.url + pathname)).text()

export function runHotModuleReloadHmrTest({ source, nextConfig }: HmrOptions) {
  const next = createHmrApp({ source, nextConfig })
  const { basePath } = nextConfig

  test.describe('delete a page and add it back', () => {
    test('should load the page properly', async ({ browser }) => {
      const contactPagePath = path.join('pages', 'hmr', 'contact.js')
      const newContactPagePath = path.join('pages', 'hmr', '_contact.js')
      await openPage(browser, next, basePath + '/hmr/contact')
      try {
        const text = await elementText(browser, 'p')
        expect(text).toBe('This is the contact page.')

        expect(await cliOutput(next)).toMatch(/GET .*\/hmr\/contact 200/)
        let cliOutputLength = (await cliOutput(next)).length

        // Rename the file to mimic a deleted page
        await next.call('renameFile', contactPagePath, newContactPagePath)

        await retry(async () => {
          expect(await bodyText(browser)).toMatch(/This page could not be found/)
        })
        expect((await cliOutput(next)).slice(cliOutputLength)).toMatch(/GET .*\/hmr\/contact 404/)
        cliOutputLength = (await cliOutput(next)).length

        // Rename the file back to the original filename
        await next.call('renameFile', newContactPagePath, contactPagePath)

        // wait until the page comes back
        await retry(async () => {
          expect(await bodyText(browser)).toMatch(/This is the contact page/)
        })
        expect((await cliOutput(next)).slice(cliOutputLength)).toMatch(/GET .*\/hmr\/contact 200/)
      } finally {
        await next.call('renameFile', newContactPagePath, contactPagePath).catch(() => {})
      }
    })
  })

  test.describe('editing a page', () => {
    test('should detect the changes and display it', async ({ browser }) => {
      await openPage(browser, next, basePath + '/hmr/about')
      const text = await elementText(browser, 'p')
      expect(text).toBe('This is the about page.')

      const aboutPagePath = path.join('pages', 'hmr', 'about.js')

      const originalContent = await next.call<string>('readFile', aboutPagePath)
      const editedContent = originalContent.replace('This is the about page', 'COOL page')

      // change the content
      try {
        await next.patchFile(aboutPagePath, editedContent)
        await retry(async () => {
          expect(await bodyText(browser)).toMatch(/COOL page/)
        })
      } finally {
        // add the original content
        await next.patchFile(aboutPagePath, originalContent)
      }

      await retry(async () => {
        expect(await bodyText(browser)).toMatch(/This is the about page/)
      })
    })

    // A page with a re-export is turned into a different module (a facade) than a page
    // without one, so this changes which module the page's client entry points at.
    test('should keep updating a page that adds and removes a re-export', async ({ browser }) => {
      await openPage(browser, next, basePath + '/hmr/reexport')
      expect(await elementText(browser, 'p')).toBe('This is the reexport page.')

      const pagePath = path.join('pages', 'hmr', 'reexport.js')
      const originalContent = await next.call<string>('readFile', pagePath)
      const reexport = "export { default as Reexported } from '../../components/hmr/reexported'\n"

      try {
        await next.patchFile(
          pagePath,
          reexport + originalContent.replace('the reexport page', 'the reexport page 1')
        )
        await retry(async () => {
          expect(await elementText(browser, 'p')).toBe('This is the reexport page 1.')
        })

        await next.patchFile(
          pagePath,
          reexport + originalContent.replace('the reexport page', 'the reexport page 2')
        )
        await retry(async () => {
          expect(await elementText(browser, 'p')).toBe('This is the reexport page 2.')
        })

        await next.patchFile(
          pagePath,
          originalContent.replace('the reexport page', 'the reexport page 3')
        )
        await retry(async () => {
          expect(await elementText(browser, 'p')).toBe('This is the reexport page 3.')
        })
      } finally {
        await next.patchFile(pagePath, originalContent)
      }
    })

    test('should not reload unrelated pages', async ({ browser }) => {
      await openPage(browser, next, basePath + '/hmr/counter')
      await browser.locator('button').first().click({ timeout: 5_000 })
      await browser.locator('button').first().click({ timeout: 5_000 })
      const text = await elementText(browser, 'p')
      expect(text).toBe('COUNT: 2')

      const aboutPagePath = path.join('pages', 'hmr', 'about.js')

      const originalContent = await next.call<string>('readFile', aboutPagePath)
      const editedContent = originalContent.replace('This is the about page', 'COOL page')

      try {
        // Change the about.js page
        await next.patchFile(aboutPagePath, editedContent)

        // Check whether the this page has reloaded or not.
        await retry(async () => {
          expect(await elementText(browser, 'p')).toMatch(/COUNT: 2/)
        })
      } finally {
        // restore the about page content.
        await next.patchFile(aboutPagePath, originalContent)
      }
    })

    // Added because of a regression in react-hot-loader, see issues: #4246 #4273
    // Also: https://github.com/vercel/styled-jsx/issues/425
    test('should update styles correctly', async ({ browser }) => {
      await openPage(browser, next, basePath + '/hmr/style')
      const initialFontSize = await styleOf(browser, '.hmr-style-page p', 'font-size')

      expect(initialFontSize).toBe('100px')

      const pagePath = path.join('pages', 'hmr', 'style.js')

      const originalContent = await next.call<string>('readFile', pagePath)
      const editedContent = originalContent.replace('100px', '200px')

      // Change the page
      await next.patchFile(pagePath, editedContent)

      try {
        // Check whether the this page has reloaded or not.
        await retry(async () => {
          expect(await styleOf(browser, '.hmr-style-page p', 'font-size')).toBe('200px')
        })
      } finally {
        // Finally is used so that we revert the content back to the original regardless of the test outcome
        // restore the about page content.
        await next.patchFile(pagePath, originalContent)
      }
    })

    // Added because of a regression in react-hot-loader, see issues: #4246 #4273
    // Also: https://github.com/vercel/styled-jsx/issues/425
    test('should update styles in a stateful component correctly', async ({ browser }) => {
      await openPage(browser, next, basePath + '/hmr/style-stateful-component')
      const pagePath = path.join('pages', 'hmr', 'style-stateful-component.js')
      const originalContent = await next.call<string>('readFile', pagePath)
      try {
        const initialFontSize = await styleOf(browser, '.hmr-style-page p', 'font-size')

        expect(initialFontSize).toBe('100px')
        const editedContent = originalContent.replace('100px', '200px')

        // Change the page
        await next.patchFile(pagePath, editedContent)

        // Check whether the this page has reloaded or not.
        await retry(async () => {
          expect(await styleOf(browser, '.hmr-style-page p', 'font-size')).toBe('200px')
        })
      } finally {
        await next.patchFile(pagePath, originalContent)
      }
    })

    // Added because of a regression in react-hot-loader, see issues: #4246 #4273
    // Also: https://github.com/vercel/styled-jsx/issues/425
    test('should update styles in a dynamic component correctly', async ({ browser }) => {
      await openPage(browser, next, basePath + '/hmr/dynamic-component')
      await openPage(browser, next, basePath + '/hmr/dynamic-component')
      const pagePath = path.join('components', 'hmr', 'dynamic.js')
      const originalContent = await next.call<string>('readFile', pagePath)
      try {
        const initialClientClassName = await readAttribute(browser, '#dynamic-component', 'class')
        const initialFontSize = await styleOf(browser, '#dynamic-component', 'font-size')

        expect(initialFontSize).toBe('100px')

        const initialHtml = await render(next, basePath + '/hmr/dynamic-component')
        expect(initialHtml.includes('100px')).toBeTruthy()

        const $initialHtml = await render$(next, basePath + '/hmr/dynamic-component')
        const initialServerClassName = $initialHtml('#dynamic-component').attr('class')

        expect(initialClientClassName === initialServerClassName).toBeTruthy()

        const editedContent = originalContent.replace('100px', '200px')

        // Change the page
        await next.patchFile(pagePath, editedContent)

        let editedClientClassName: string | null = null
        await retry(async () => {
          // Check whether the this page has reloaded or not.
          editedClientClassName = await readAttribute(browser, '#dynamic-component', 'class')
          const editedFontSize = await styleOf(browser, '#dynamic-component', 'font-size')
          const browserHtml = await browser.evaluate<string>('document.documentElement.innerHTML')

          expect(editedFontSize).toBe('200px')
          expect(browserHtml.includes('font-size:200px')).toBe(true)
          expect(browserHtml.includes('font-size:100px')).toBe(false)
        }, 10_000)

        const editedHtml = await render(next, basePath + '/hmr/dynamic-component')
        expect(editedHtml.includes('200px')).toBeTruthy()
        const $editedHtml = await render$(next, basePath + '/hmr/dynamic-component')
        const editedServerClassName = $editedHtml('#dynamic-component').attr('class')

        expect(editedClientClassName === editedServerClassName).toBe(true)
      } finally {
        // Finally is used so that we revert the content back to the original regardless of the test outcome
        // restore the about page content.
        await next.patchFile(pagePath, originalContent)
      }
    })

    test('should update text in a dynamic component correctly', async ({ browser }) => {
      await openPage(browser, next, basePath + '/hmr/dynamic-component')
      const pagePath = path.join('components', 'hmr', 'dynamic.js')
      const originalContent = await next.call<string>('readFile', pagePath)
      try {
        const initialText = await elementText(browser, '#dynamic-component')
        expect(initialText).toContain('Dynamic Component')

        const timeOrigin = await browser.evaluate('performance.timeOrigin')

        const editedContent = originalContent.replace(
          'Dynamic Component',
          'Dynamic Component UPDATED'
        )

        // Change the component text
        await next.patchFile(pagePath, editedContent)

        // Wait for HMR to propagate the text update
        await retry(async () => {
          const editedText = await elementText(browser, '#dynamic-component')
          expect(editedText).toContain('Dynamic Component UPDATED')
        })

        // Ensure the page was updated via HMR and not a full reload
        expect(await browser.evaluate('performance.timeOrigin')).toEqual(timeOrigin)
      } finally {
        // Restore the original content
        await next.patchFile(pagePath, originalContent)
      }
    })

    test('should not full reload when nonlatin characters are used', async ({ browser }) => {
      await openPage(browser, next, basePath + '/hmr/nonlatin')
      const pagePath = path.join('pages', 'hmr', 'nonlatin.js')
      const originalContent = await next.call<string>('readFile', pagePath)
      try {
        const timeOrigin = await browser.evaluate('performance.timeOrigin')
        const editedContent = originalContent.replace(
          '<div>テスト</div>',
          '<div class="updated">テスト</div>'
        )

        // Change the page
        await next.patchFile(pagePath, editedContent)

        await browser.locator('.updated').first().waitFor({ timeout: 10_000 })

        expect(await browser.evaluate('performance.timeOrigin')).toEqual(timeOrigin)
      } finally {
        // Finally is used so that we revert the content back to the original regardless of the test outcome
        // restore the about page content.
        await next.patchFile(pagePath, originalContent)
      }
    })
  })
}

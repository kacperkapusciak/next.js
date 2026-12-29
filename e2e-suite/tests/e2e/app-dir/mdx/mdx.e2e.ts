// Ported from test/e2e/app-dir/mdx/mdx.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

for (const type of ['with-mdx-rs', 'without-mdx-rs']) {
  test.describe(`mdx ${type}`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/mdx/mdx.test.ts',
      setup: {
        dependencies: {
          '@next/mdx': 'workspace:*',
          '@mdx-js/loader': '^2.2.1',
          '@mdx-js/react': '^2.2.1',
          'recma-export-filepath': '1.2.0',
          'rehype-katex': '7.0.1',
          'rehype-slug': '6.0.0',
          'remark-gfm': '4.0.1',
          'remark-toc': '9.0.0',
        },
        env: {
          WITH_MDX_RS: type === 'with-mdx-rs' ? 'true' : 'false',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

    test.describe('app directory', () => {
      test('should work in initial html', async () => {
        const $ = await render('/')
        expect($('h1').text()).toBe('Hello World')
        expect($('p').text()).toBe('This is MDX!')
      })

      test('should work using browser', async ({ browser }) => {
        await openPage(browser, next, '/')
        await expect(browser.locator('h1').first()).toHaveText('Hello World')
        await expect(browser.locator('p').first()).toHaveText('This is MDX!')
      })

      test('should work in initial html with mdx import', async () => {
        const $ = await render('/import')
        expect($('h1').text()).toBe('This is a title')
        expect($('p').text()).toBe('This is a paragraph')
      })

      test('should work using browser with mdx import', async ({ browser }) => {
        await openPage(browser, next, '/import')
        await expect(browser.locator('h1').first()).toHaveText('This is a title')
        await expect(browser.locator('p').first()).toHaveText('This is a paragraph')
      })

      test('should allow overriding components', async ({ browser }) => {
        await openPage(browser, next, '/')
        await browser.locator('h1').first().waitFor({ timeout: 5_000 })
        expect(await computedCss(browser, 'h1', 'color')).toBe('rgb(255, 0, 0)')
      })

      test('should allow importing client components', async () => {
        const $ = await render('/')
        expect($('h2').text()).toBe('This is a client component')
      })

      test('should work with next/image', async () => {
        const $ = await render('/image')
        expect($('img').attr('src')).toBe(
          `/_next/image?url=%2Ftest.jpg&w=384&q=75${await next.call<string>('getDeploymentIdQuery', true)}`
        )
      })

      if (type === 'without-mdx-rs') {
        test('should run recma plugins', async () => {
          const $ = await render('/recma-plugin')
          const html = $('html').html()!
          expect(html.includes('recma-plugin/page.mdx')).toBe(true)
          expect($('#recma-plugin').text()).toBe('Recma plugin')
        })

        test('should run rehype plugins', async () => {
          const $ = await render('/rehype-plugin')
          const html = $('html').html()!
          expect(html.includes('<mi>C</mi>')).toBe(true)
          expect(html.includes('<mi>L</mi>')).toBe(true)
          expect($('#rehype-plugin').text()).toBe('Rehype plugin')
        })

        test('should run remark plugins', async () => {
          const $ = await render('/remark-plugin')
          const html = $('html').html()!
          expect(html.includes('The Table')).toBe(true)
          expect($('a[href="#todo-list"]').text()).toBe('Todo List')

          expect($('input[type="checkbox"]').length).toBe(2)
          expect($('input[type="checkbox"][checked]').length).toBe(1)
        })
      }
    })

    test.describe('pages directory', () => {
      test('should work in initial html', async () => {
        const $ = await render('/pages')
        expect($('h1').text()).toBe('Hello World')
        expect($('p').text()).toBe('This is MDX!')
      })

      // Recommended for tests that need a full browser
      test('should work using browser', async ({ browser }) => {
        await openPage(browser, next, '/pages')
        await expect(browser.locator('h1').first()).toHaveText('Hello World')
        await expect(browser.locator('p').first()).toHaveText('This is MDX!')
      })

      test('should work in initial html with mdx import', async () => {
        const $ = await render('/pages/import')
        expect($('h1').text()).toBe('This is a title')
        expect($('p').text()).toBe('This is a paragraph')
      })

      test('should work using browser with mdx import', async ({ browser }) => {
        await openPage(browser, next, '/pages/import')
        await expect(browser.locator('h1').first()).toHaveText('This is a title')
        await expect(browser.locator('p').first()).toHaveText('This is a paragraph')
      })

      test('should allow overriding components', async ({ browser }) => {
        await openPage(browser, next, '/pages')
        await browser.locator('h1').first().waitFor({ timeout: 5_000 })
        expect(await computedCss(browser, 'h1', 'color')).toBe('rgb(255, 0, 0)')
      })
    })
  })
}

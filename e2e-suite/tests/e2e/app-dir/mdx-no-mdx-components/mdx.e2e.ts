// Ported from test/e2e/app-dir/mdx-no-mdx-components/mdx.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('mdx', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/mdx-no-mdx-components/mdx.test.ts',
    setup: {
      dependencies: {
        '@next/mdx': 'workspace:*',
        '@mdx-js/loader': '^2.2.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test.describe('app directory', () => {
    test('should work in initial html', async () => {
      const $ = await render$('/')
      expect($('h1').text()).toBe('Hello World')
      expect($('p').text()).toBe('This is MDX!')
    })

    test('should work using browser', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect(browser.locator('h1').first()).toHaveText('Hello World')
      await expect(browser.locator('p').first()).toHaveText('This is MDX!')
    })

    test('should allow importing client components', async () => {
      const $ = await render$('/')
      expect($('h2').text()).toBe('This is a client component')
    })
  })

  test.describe('pages directory', () => {
    test('should work in initial html', async () => {
      const $ = await render$('/pages')
      expect($('h1').text()).toBe('Hello World')
      expect($('p').text()).toBe('This is MDX!')
    })
  })
})

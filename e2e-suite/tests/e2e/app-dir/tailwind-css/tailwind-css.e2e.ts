// Ported from test/e2e/app-dir/tailwind-css/tailwind-css.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'
import { element } from '../element.util.ts'

test.describe('tailwind-css', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/tailwind-css/tailwind-css.test.ts',
    setup: {
      dependencies: {
        autoprefixer: '10.4.19',
        postcss: '8.4.38',
        tailwindcss: '3.4.4',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('works when importing tailwind/tailwind.css', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(await element(browser, '.text-6xl')).toHaveText(/Welcome to/)
    await element(browser, '#test-link')
    expect(await computedCss(browser, '#test-link', 'color')).toBe('rgb(37, 99, 235)')

    const cliOutput = await next.get<string>('cliOutput')
    expect(cliOutput).not.toContain('Module not found')
    expect(cliOutput).not.toContain("Can't resolve")
  })
})

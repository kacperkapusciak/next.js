// Ported from test/production/app-dir/metadata-spread-types/metadata-spread-types.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function matchMultiDom(browser: Browser, queryKey: string, expected: Record<string, string>) {
  for (const [key, content] of Object.entries(expected)) {
    const values = await browser.evaluate(
      (selector: string) =>
        Array.from(document.querySelectorAll(selector), (el) => el.getAttribute('content')),
      `meta[${queryKey}="${key}"]`
    )
    expect(values).toContain(content)
  }
}

test.describe('metadata spread types', () => {
  const next = createNextApp({
    source: 'test/production/app-dir/metadata-spread-types/metadata-spread-types.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should allow spreading resolved parent metadata into child metadata', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Verify page title from child's generateMetadata
    expect(await browser.title()).toBe('Page title')

    // Verify openGraph metadata is correctly merged
    await matchMultiDom(browser, 'property', {
      'og:title': 'Page OG title',
      'og:description': 'Page OG description',
      'og:url': 'https://example.com',
      'og:site_name': 'Example Site',
    })

    // Verify twitter metadata is correctly merged
    await matchMultiDom(browser, 'name', {
      'twitter:title': 'Page Twitter title',
      'twitter:description': 'Page Twitter description',
      'twitter:site': '@example',
      'twitter:creator': '@creator',
    })
  })

  test('should allow spreading entire resolved parent metadata', async ({ browser }) => {
    await openPage(browser, next, '/spread-all')

    // Verify page title is overridden
    expect(await browser.title()).toBe('Spread all page')

    // Verify parent metadata is inherited
    expect(
      await browser.evaluate(
        () => document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? null
      )
    ).toBe('Layout description')
  })
})

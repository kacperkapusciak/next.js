// Ported from test/e2e/app-dir/resuming-head-runtime-search-param/resuming-head-runtime-search-param.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('resuming-head-runtime-search-param', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/resuming-head-runtime-search-param/resuming-head-runtime-search-param.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not show resumable slots error when using runtime search params', async ({
    browser,
  }) => {
    await openPage(browser, next, '/?foo=bar&test=123')

    // Check that the page renders correctly
    const paragraph = browser.locator('p').first()
    await paragraph.waitFor({ timeout: 10_000 })
    await expect(paragraph).toContainText('hello world')

    // Wait for dynamic content to load (it's rendered inside the first p element)
    const dynamicHole = browser.locator('p p').first()
    await dynamicHole.waitFor({ timeout: 10_000 })
    await expect(dynamicHole).toContainText('Dynamic Hole')

    // Check server logs for the specific error message
    expect(await next.get<string>('cliOutput')).not.toContain(
      "Couldn't find all resumable slots by key/index during replaying. The tree doesn't match so React will fallback to client rendering."
    )
  })
})

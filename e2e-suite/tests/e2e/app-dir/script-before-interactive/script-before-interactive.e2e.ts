// Ported from test/e2e/app-dir/script-before-interactive/script-before-interactive.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Script component with beforeInteractive strategy CSS class rendering', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/script-before-interactive/script-before-interactive.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render script tag with correct class attribute instead of classname', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Wait for the page to fully load
    const script = browser.locator('script#example-script').first()
    await script.waitFor({ state: 'attached' })

    // Get the HTML content to check the actual rendered attributes
    const html = await browser.evaluate(() => document.documentElement.innerHTML)

    // Check that the script tag has 'class' attribute, not 'classname'
    expect(html).toContain('class="example-class"')
    expect(html).not.toContain('classname="example-class"')

    // Also verify the script element directly
    expect(await script.getAttribute('class')).toBe('example-class')
  })

  test('should execute beforeInteractive script correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Check that the script executed by looking for its side effects
    const hasExecuted = await browser.evaluate(
      () =>
        (window as unknown as { beforeInteractiveExecuted?: boolean })
          .beforeInteractiveExecuted === true
    )

    expect(hasExecuted).toBe(true)
  })

  test('should render script in document head with beforeInteractive strategy', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Check that the script is in the head section
    const scriptInHead = await browser.evaluate(
      () => document.head.querySelector('#example-script') !== null
    )

    expect(scriptInHead).toBe(true)
  })

  test('should render multiple beforeInteractive scripts with correct class attributes', async ({
    browser,
  }) => {
    await openPage(browser, next, '/multiple')

    const html = await browser.evaluate(() => document.documentElement.innerHTML)

    // Check that both scripts have correct class attributes
    expect(html).toContain('class="first-script"')
    expect(html).toContain('class="second-script"')
    expect(html).not.toContain('classname="first-script"')
    expect(html).not.toContain('classname="second-script"')
  })
})

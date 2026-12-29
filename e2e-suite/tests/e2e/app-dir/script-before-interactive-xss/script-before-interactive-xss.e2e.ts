// Ported from test/e2e/app-dir/script-before-interactive-xss/script-before-interactive-xss.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('next/script beforeInteractive inline payload escaping', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/script-before-interactive-xss/script-before-interactive-xss.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should html-escape forwarded string props so they cannot break out of the inline __next_s script', async ({
    browser,
  }) => {
    const html = await (await fetch(next.url + '/')).text()

    // The attacker-controlled prop values must not appear verbatim in the HTML.
    // If they do, the `</script>` inside terminates the inline __next_s push
    // script at the HTML tokenizer level and the trailing <script> executes.
    expect(html).not.toContain('</script><script>window.__xssInlineInnerHTML=true</script>')
    expect(html).not.toContain('</script><script>window.__xssInlineChildren=true</script>')
    expect(html).not.toContain('</script><script>window.__xssSrc=true</script>')

    // The fixture's <PwnDetector /> exposes each result as a `data-*`
    // attribute on `[data-testid="xss-status"]`. `data-ready="true"` flips
    // after the effect populates the results.
    //
    //   - `data-xss-*` must all be "false" (no injected script ran)
    //   - `data-escape-proof-*` must all be "true" for the inline scripts —
    //     their bodies evaluate a `<`/`>`/`&&` expression, so `true` proves
    //     both "the script ran" and "the HTML-escape round-trip didn't
    //     mangle the source"
    //   - `data-loaded-src` must be "true" (external script fetched and ran)
    await openPage(browser, next, '/')
    const status = browser.locator('[data-testid="xss-status"]')

    await expect(status).toHaveAttribute('data-ready', 'true', { timeout: 3000 })

    await expect(status).toHaveAttribute('data-xss-inline-innerhtml', 'false')
    await expect(status).toHaveAttribute('data-xss-inline-children', 'false')
    await expect(status).toHaveAttribute('data-xss-src', 'false')
    await expect(status).toHaveAttribute('data-escape-proof-inline-innerhtml', 'true')
    await expect(status).toHaveAttribute('data-escape-proof-inline-children', 'true')
    await expect(status).toHaveAttribute('data-loaded-src', 'true')
  })
})

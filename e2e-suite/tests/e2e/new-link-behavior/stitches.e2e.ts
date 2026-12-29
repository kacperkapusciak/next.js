// Ported from test/e2e/new-link-behavior/stitches.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { computedCss } from '../../../support/page.ts'

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe('New Link Behavior with stitches', () => {
  const next = createNextApp({
    source: 'test/e2e/new-link-behavior/stitches.test.ts',
    setup: {
      files: {
        pages: fileRef('stitches/pages'),
        components: fileRef('stitches/components'),
        'next.config.js': fileRef('stitches/next.config.js'),
        'stitches.config.js': fileRef('stitches/stitches.config.js'),
      },
      dependencies: {
        '@stitches/react': '^1.2.6',
        next: 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render <a>', async ({ browser }) => {
    await openPage(browser, next, `/`)
    const element = browser.locator('a[href="/about"]')
    await element.waitFor({ timeout: 5_000 })

    expect(await computedCss(browser, 'a[href="/about"]', 'color')).toBe('rgb(78, 39, 231)')

    await expect(element).toHaveText('Visit About')
  })
})

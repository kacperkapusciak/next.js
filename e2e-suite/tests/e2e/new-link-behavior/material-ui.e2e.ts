// Ported from test/e2e/new-link-behavior/material-ui.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe('New Link Behavior with material-ui', () => {
  const next = createNextApp({
    source: 'test/e2e/new-link-behavior/material-ui.test.ts',
    setup: {
      files: {
        pages: fileRef('material-ui/pages'),
        src: fileRef('material-ui/src'),
        'next.config.js': fileRef('material-ui/next.config.js'),
      },
      dependencies: {
        '@emotion/cache': '11.10.5',
        '@emotion/react': '11.10.6',
        '@emotion/server': '11.10.0',
        '@emotion/styled': '11.10.6',
        '@mui/icons-material': '5.11.16',
        '@mui/material': '5.11.16',
        'prop-types': '15.8.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render MuiLink with <a>', async ({ browser }) => {
    await openPage(browser, next, '/')
    const element = browser.locator('a[href="/about"]')
    await element.waitFor({ timeout: 5000 })

    const color = await browser.evaluate(
      () => getComputedStyle(document.querySelector('a[href="/about"]')!).color
    )
    expect(color).toBe('rgb(25, 133, 123)')

    await expect(element).toHaveText('Go to the about page')
  })
})

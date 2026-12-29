// Ported from test/e2e/app-dir/pages-to-app-routing/optional-catch-all-root.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// A pages optional catch-all (`[[...slug]]`) owns `/` by absorbing zero
// segments, but a root-level dynamic app route (`app/[lang]`) does not own `/`
// (it requires one segment). Navigating to `/` from a Pages Router page must
// therefore stay a client-side navigation and must not hard-navigate to the App
// Router. The page renders correctly either way (the server owns `/`), so the
// hard navigation is detected from the document request rather than the
// rendered text.
test.describe('pages-to-app-routing with a pages optional catch-all owning the root', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/pages-to-app-routing/optional-catch-all-root.test.ts',
    setup: { files: fileRef('fixtures/cross-router-shadowing-optional-catch-all') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Production only: in dev, navigating to the optional catch-all index `/`
  // always hard-navigates because its data response 404s and the Pages Router
  // falls back to a full reload, which would mask what this test verifies. That
  // dev-only 404 is a separate pre-existing issue.
  test(
    'should client-navigate to the root without a hard navigation',
    { skip: isNextDev && 'the index data response 404s in dev' },
    async ({ browser }) => {
      // A two-segment path no app route matches, so it is owned by the pages
      // optional catch-all (a one-segment path like `/start` would be the app
      // `/[lang]` route instead).
      await openPage(browser, next, '/start/here')
      await expect(browser.locator('#page-title')).toHaveText('Pages Optional Catchall: start/here')

      let didHardNavigateToRoot = false
      livePage().on('request', (req) => {
        if (req.isNavigationRequest() && new URL(req.url()).pathname === '/') {
          didHardNavigateToRoot = true
        }
      })

      await browser.locator('#to-home-link').click({ timeout: 5_000 })

      await expect(browser.locator('#page-title')).toHaveText('Pages Home', { timeout: 15_000 })

      expect(didHardNavigateToRoot).toBe(false)
    }
  )
})

// Ported from test/development/app-dir/dev-overlay-pending-version-info/dev-overlay-pending-version-info.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

// The fixture's next.config.js makes the dev server's registry request
// (used for the version staleness indicator) hang until the test creates the
// `release-registry` marker file.

for (const { router, pathname, file, content } of [
  {
    router: 'app router',
    pathname: '/',
    file: 'app/page.tsx',
    content: 'hello world',
  },
  {
    router: 'pages router',
    pathname: '/pages-router',
    file: 'pages/pages-router.tsx',
    content: 'hello pages',
  },
]) {
  test.describe(`dev-overlay-pending-version-info (${router})`, () => {
    const next = createNextApp({
      source:
        'test/development/app-dir/dev-overlay-pending-version-info/dev-overlay-pending-version-info.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('shows build errors while the registry request is pending and updates the version once it resolves', async ({
      browser,
    }) => {
      const versionStatus = browser.locator('.nextjs-container-build-error-version-status').first()

      await openPage(browser, next, pathname)
      await expect(browser.locator('p').first()).toHaveText(content)

      await next.patchFile(file, (source) =>
        source!.replace(
          'export default function Page',
          "import 'does-not-exist'\n\nexport default function Page"
        )
      )

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxDescription()).toBe(
        "Module not found: Can't resolve 'does-not-exist'"
      )
      await versionStatus.waitFor({ timeout: 10_000 })
      expect(await versionStatus.textContent()).toContain('(unknown)')

      await next.patchFile('release-registry', '')

      await expect(versionStatus).toContainText('(outdated)', { timeout: 10_000 })

      // A late version update must not clear the current build error.
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxDescription()).toBe(
        "Module not found: Can't resolve 'does-not-exist'"
      )
    })
  })
}

// Ported from test/development/repeated-dev-edits/repeated-dev-edits.test.ts
// Sandbox: fresh
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'

const sourceDir = path.resolve(
  import.meta.dirname,
  '../../../../test/development/repeated-dev-edits'
)

test.describe('repeated-dev-edits', () => {
  const next = createNextApp({
    source: 'test/development/repeated-dev-edits/repeated-dev-edits.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Recommended for tests that check HTML. Cheerio is a HTML parser that has a jQuery like API.
  test('should not break the hydration ', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('version-1')

    const pagePath = 'pages/index.tsx'
    const pageContent = String(await readFile(path.join(sourceDir, pagePath)))

    await next.patchFile(pagePath, pageContent.replaceAll('version-1', 'version-2'))
    await browser.locator('#version-2').waitFor({ timeout: 10_000 })
    await expect(browser.locator('p').first()).toHaveText('version-2')

    // Verify no hydration mismatch:
    await overlay(browser).waitForNoRedbox()

    await next.patchFile(pagePath, pageContent.replaceAll('version-1', 'version-3'))
    await browser.locator('#version-3').waitFor({ timeout: 10_000 })
    await expect(browser.locator('p').first()).toHaveText('version-3')

    // Verify no hydration mismatch:
    await overlay(browser).waitForNoRedbox()

    await browser.reload()

    // Verify no hydration mismatch:
    await overlay(browser).waitForNoRedbox()
  })
})

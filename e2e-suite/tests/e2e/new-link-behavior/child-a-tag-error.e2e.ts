// Ported from test/e2e/new-link-behavior/child-a-tag-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectRedbox } from '../../../support/overlay.ts'

test.describe('New Link Behavior with <a> child', () => {
  const next = createNextApp({
    source: 'test/e2e/new-link-behavior/child-a-tag-error.test.ts',
    setup: {
      files: {
        pages: fileRef('child-a-tag-error/pages'),
        'next.config.js': fileRef('child-a-tag-error/next.config.js'),
      },
      dependencies: {
        next: 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should throw error with <a> child', async ({ browser }) => {
    await openPage(browser, next, `/`)
    const link = await browser.locator('a[href="/about"]').count()

    if (isNextDev) {
      expect(await next.get<string>('cliOutput')).toContain(
        'Error: Invalid <Link> with <a> child. Please remove <a> or use <Link legacyBehavior>'
      )
      await expectRedbox(
        browser,
        `
       {
         "description": "Invalid <Link> with <a> child. Please remove <a> or use <Link legacyBehavior>.
       Learn more: https://nextjs.org/docs/messages/invalid-new-link-with-extra-anchor",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
      expect(link).toBe(0)
    } else {
      expect(link).toBeGreaterThan(0)
    }
  })
})

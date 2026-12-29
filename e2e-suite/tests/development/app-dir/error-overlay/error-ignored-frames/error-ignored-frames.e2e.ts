// Ported from test/development/app-dir/error-overlay/error-ignored-frames/error-ignored-frames.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../../support/overlay.ts'

async function toggleCollapseCallStackFrames(browser: Browser) {
  const attribute = 'data-nextjs-call-stack-ignored-list-toggle-button'
  const button = browser.locator(`[${attribute}]`).first()
  await button.waitFor({ timeout: 5_000 })
  const lastExpanded = await button.getAttribute(attribute)
  await button.click()

  await expect.poll(() => button.getAttribute(attribute), { timeout: 3_000 }).not.toBe(lastExpanded)
}

test.describe('error-ignored-frames', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/error-overlay/error-ignored-frames/error-ignored-frames.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should be able to collapse ignored frames in server component', async ({ browser }) => {
    await openPage(browser, next, '/')
    await overlay(browser).waitForRedbox()

    const defaultStack = (await overlay(browser).getRedboxCallStack())!
    await expectInlineSnapshot(
      defaultStack,
      `
     [
       "Page app/page.tsx (2:9)",
     ]
    `
    )

    await toggleCollapseCallStackFrames(browser)

    const expandedStack = (await overlay(browser).getRedboxCallStack())!
    const ignoreListedStack = expandedStack.filter((line) => !defaultStack.includes(line))
    // We don't care about the exact stack trace that was ignore-listed.
    // It'll contain implementation details that may change and
    // shouldn't break this test.
    expect(ignoreListedStack).not.toHaveLength(0)
  })

  test('should be able to collapse ignored frames in client component', async ({ browser }) => {
    await openPage(browser, next, '/client')
    await overlay(browser).waitForRedbox()

    const defaultStack = (await overlay(browser).getRedboxCallStack())!
    await expectInlineSnapshot(
      defaultStack,
      `
     [
       "Page app/client/page.tsx (4:9)",
     ]
    `
    )

    await toggleCollapseCallStackFrames(browser)

    const expandedStack = (await overlay(browser).getRedboxCallStack())!
    const ignoreListedStack = expandedStack.filter((line) => !defaultStack.includes(line))
    // We don't care about the exact stack trace that was ignore-listed.
    // It'll contain implementation details that may change and
    // shouldn't break this test.
    expect(ignoreListedStack).not.toHaveLength(0)
  })

  test('should be able to collapse ignored frames in interleaved call stack', async ({
    browser,
  }) => {
    await openPage(browser, next, '/interleaved')
    await overlay(browser).waitForRedbox()

    const defaultStack = (await overlay(browser).getRedboxCallStack())!
    if (next.isTurbopack) {
      await expectInlineSnapshot(
        defaultStack,
        `
       [
         "<unknown> app/interleaved/page.tsx (7:11)",
         "Page app/interleaved/page.tsx (6:36)",
       ]
      `
      )
    } else {
      await expectInlineSnapshot(
        defaultStack,
        `
       [
         "eval app/interleaved/page.tsx (7:11)",
         "Page app/interleaved/page.tsx (6:36)",
       ]
      `
      )
    }

    await toggleCollapseCallStackFrames(browser)

    const expandedStack = (await overlay(browser).getRedboxCallStack())!
    const ignoreListedStack = expandedStack.filter((line) => !defaultStack.includes(line))
    // We don't care about the exact stack trace that was ignore-listed.
    // It'll contain implementation details that may change and
    // shouldn't break this test.
    expect(ignoreListedStack).not.toHaveLength(0)
  })

  test('should be able to collapse pages router ignored frames', async ({ browser }) => {
    await openPage(browser, next, '/pages')
    await overlay(browser).waitForRedbox()

    const defaultStack = (await overlay(browser).getRedboxCallStack())!
    await expectInlineSnapshot(
      defaultStack,
      `
     [
       "Page pages/pages.tsx (2:9)",
     ]
    `
    )

    await toggleCollapseCallStackFrames(browser)

    const expandedStack = (await overlay(browser).getRedboxCallStack())!
    const ignoreListedStack = expandedStack.filter((line) => !defaultStack.includes(line))
    // We don't care about the exact stack trace that was ignore-listed.
    // It'll contain implementation details that may change and
    // shouldn't break this test.
    expect(ignoreListedStack).not.toHaveLength(0)
  })
})

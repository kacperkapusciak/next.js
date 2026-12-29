// Ported from test/development/app-dir/hmr-dep-accept/hmr-dep-accept.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('hmr-dep-accept', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-dep-accept/hmr-dep-accept.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('dependency accept', () => {
    test('parent accepts child dependency update without re-evaluating', async ({ browser }) => {
      await openPage(browser, next, '/dep-accept')

      // Wait for initial render and hydration (eval time only appears after useEffect)
      await expect(browser.locator('#dep-value')).toHaveText('initial', { timeout: 3_000 })
      await browser.locator('#parent-eval-time').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#parent-eval-time')).toHaveText(/Parent Evaluated At: \d+/, {
        timeout: 3_000,
      })

      // Capture the parent evaluation timestamp
      const parentEvalTime = await browser.locator('#parent-eval-time').textContent()

      // Verify initial accept call count
      const initialCallCount = await browser.locator('#accept-call-count').textContent()
      expect(initialCallCount).toBe('Accept Calls: 0')

      // Patch the dependency to change its exported value
      await next.patchFile('app/dep-accept/dep.ts', (content) =>
        content!.replace("'initial'", "'updated'")
      )

      // Wait for the accept callback to fire and update the UI
      await expect(browser.locator('#dep-value')).toHaveText('updated', { timeout: 3_000 })

      // The accept callback should have been called
      await expect(browser.locator('#accept-call-count')).toHaveText('Accept Calls: 1', {
        timeout: 3_000,
      })

      // The parent module should NOT have been re-evaluated
      const newParentEvalTime = await browser.locator('#parent-eval-time').textContent()
      expect(newParentEvalTime).toBe(parentEvalTime)
    })
  })

  test.describe('dependency accept with array', () => {
    test('parent accepts multiple child dependencies via array', async ({ browser }) => {
      await openPage(browser, next, '/dep-accept-array')

      // Wait for initial render
      await expect(browser.locator('#dep-a-value')).toHaveText('initial-a', { timeout: 3_000 })
      await expect(browser.locator('#dep-b-value')).toHaveText('initial-b', { timeout: 3_000 })
      await browser.locator('#parent-eval-time').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#parent-eval-time')).toHaveText(/Parent Evaluated At: \d+/, {
        timeout: 3_000,
      })

      const parentEvalTime = await browser.locator('#parent-eval-time').textContent()

      // Patch dep-a
      await next.patchFile('app/dep-accept-array/dep-a.ts', (content) =>
        content!.replace("'initial-a'", "'updated-a'")
      )

      await expect(browser.locator('#dep-a-value')).toHaveText('updated-a', { timeout: 3_000 })

      await expect(browser.locator('#accept-call-count')).toHaveText('Accept Calls: 1', {
        timeout: 3_000,
      })

      // Parent should NOT have been re-evaluated
      const evalTimeAfterA = await browser.locator('#parent-eval-time').textContent()
      expect(evalTimeAfterA).toBe(parentEvalTime)

      // Patch dep-b
      await next.patchFile('app/dep-accept-array/dep-b.ts', (content) =>
        content!.replace("'initial-b'", "'updated-b'")
      )

      await expect(browser.locator('#dep-b-value')).toHaveText('updated-b', { timeout: 3_000 })

      await expect(browser.locator('#accept-call-count')).toHaveText('Accept Calls: 2', {
        timeout: 3_000,
      })

      // Parent should still NOT have been re-evaluated
      const evalTimeAfterB = await browser.locator('#parent-eval-time').textContent()
      expect(evalTimeAfterB).toBe(parentEvalTime)
    })
  })

  test.describe('dependency accept via module.hot (CJS)', () => {
    test('CJS module registers module.hot.accept and receives dep updates', async ({ browser }) => {
      await openPage(browser, next, '/dep-accept-cjs')

      // Wait for initial render
      await expect(browser.locator('#dep-value')).toHaveText('initial', { timeout: 3_000 })
      await browser.locator('#parent-eval-time').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#parent-eval-time')).toHaveText(/Parent Evaluated At: \d+/, {
        timeout: 3_000,
      })

      const parentEvalTime = await browser.locator('#parent-eval-time').textContent()

      await expect(browser.locator('#accept-call-count')).toHaveText('Accept Calls: 0')

      // Patch the dependency
      await next.patchFile('app/dep-accept-cjs/dep.cjs', (content) =>
        content!.replace("'initial'", "'updated'")
      )

      // dep-observer.cjs handles the update via module.hot.accept
      await expect(browser.locator('#dep-value')).toHaveText('updated', { timeout: 3_000 })

      await expect(browser.locator('#accept-call-count')).toHaveText('Accept Calls: 1', {
        timeout: 3_000,
      })

      // page.tsx should NOT have been re-evaluated (no full reload)
      const newParentEvalTime = await browser.locator('#parent-eval-time').textContent()
      expect(newParentEvalTime).toBe(parentEvalTime)
    })
  })

  test.describe('dependency decline', () => {
    test('declining a dependency triggers full reload on update', async ({ browser }) => {
      await openPage(browser, next, '/dep-decline')

      // Wait for initial render
      await expect(browser.locator('#dep-value')).toHaveText('initial', { timeout: 3_000 })
      await browser.locator('#parent-eval-time').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#parent-eval-time')).toHaveText(/Parent Evaluated At: \d+/, {
        timeout: 3_000,
      })

      const parentEvalTime = await browser.locator('#parent-eval-time').textContent()

      await browser.evaluate('window.beforeDecline = true')

      // Patch the declined dependency
      await next.patchFile('app/dep-decline/dep.ts', (content) =>
        content!.replace("'initial'", "'updated'")
      )

      // Since the dep is declined, the update should cause a full page reload.
      // After reload, the page re-evaluates with the new dep value.
      await expect(browser.locator('#dep-value')).toHaveText('updated', { timeout: 3_000 })

      // A full reload clears window state, unlike Fast Refresh.
      expect(await browser.evaluate('window.beforeDecline === undefined')).toBe(true)

      // The parent module SHOULD have been re-evaluated (full reload)
      await expect
        .poll(() => browser.locator('#parent-eval-time').textContent(), { timeout: 3_000 })
        .not.toBe(parentEvalTime)
    })
  })

  test.describe('dependency decline with array', () => {
    test('declining multiple dependencies via array triggers full reload', async ({ browser }) => {
      await openPage(browser, next, '/dep-decline-array')

      // Wait for initial render
      await expect(browser.locator('#dep-a-value')).toHaveText('initial-a', { timeout: 3_000 })
      await expect(browser.locator('#dep-b-value')).toHaveText('initial-b', { timeout: 3_000 })
      await browser.locator('#parent-eval-time').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#parent-eval-time')).toHaveText(/Parent Evaluated At: \d+/, {
        timeout: 3_000,
      })

      const parentEvalTime = await browser.locator('#parent-eval-time').textContent()

      await browser.evaluate('window.beforeDecline = true')

      // Patch dep-a (declined) — should trigger full reload
      await next.patchFile('app/dep-decline-array/dep-a.ts', (content) =>
        content!.replace("'initial-a'", "'updated-a'")
      )

      await expect(browser.locator('#dep-a-value')).toHaveText('updated-a', { timeout: 3_000 })

      // A full reload clears window state, unlike Fast Refresh.
      expect(await browser.evaluate('window.beforeDecline === undefined')).toBe(true)

      // The parent module SHOULD have been re-evaluated (full reload)
      await expect
        .poll(() => browser.locator('#parent-eval-time').textContent(), { timeout: 3_000 })
        .not.toBe(parentEvalTime)
    })
  })
})

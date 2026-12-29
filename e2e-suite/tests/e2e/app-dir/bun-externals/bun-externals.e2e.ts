// Ported from test/e2e/app-dir/bun-externals/bun-externals.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely inspects local build artifacts that deploy tests do not expose.
test.describe('app-dir - bun externals', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/bun-externals/bun-externals.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should handle bun builtins as external modules', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/')).text())

    // When not running in Bun, these should throw "Cannot find module" errors
    expect($('#bun-ffi').text()).toBe('external (not found)')
    expect($('#bun-jsc').text()).toBe('external (not found)')
    expect($('#bun-sqlite').text()).toBe('external (not found)')
    expect($('#bun-test').text()).toBe('external (not found)')
    expect($('#bun-wrap').text()).toBe('external (not found)')
    expect($('#bun').text()).toBe('external (not found)')
  })

  test('should handle bun builtins in server actions', async ({ browser }) => {
    await openPage(browser, next, '/server-action')

    await browser.locator('#test-action').click({ timeout: 5_000 })

    const result = browser.locator('#action-result')
    await result.waitFor({ timeout: 10_000 })
    await expect(result).toContainText('All Bun modules are external')
  })

  test('should handle bun builtins in route handlers', async () => {
    const response = await fetch(next.url + '/api/bun-externals')
    const data = await response.json()

    expect(data.bunFfi).toBe('external')
    expect(data.bunJsc).toBe('external')
    expect(data.bunSqlite).toBe('external')
    expect(data.bunTest).toBe('external')
    expect(data.bunWrap).toBe('external')
    expect(data.bun).toBe('external')
  })

  test('should handle bun builtins in edge runtime', async () => {
    const response = await fetch(next.url + '/api/edge-bun-externals')
    expect(await response.json()).toMatch(
      /(Error: Cannot find module 'bun.*'|Error: Failed to load external module bun.*)/
    )
  })

  if (!isTurbopack && !isNextDev) {
    test('should not bundle bun builtins in server bundles', async () => {
      await fetch(next.url + '/')
      const rscBundle = await next.call<string>('readFile', '.next/server/app/page.js')

      expect(rscBundle).not.toContain('bun:ffi implementation')
      expect(rscBundle).not.toContain('bun:jsc implementation')
      expect(rscBundle).not.toContain('bun:sqlite implementation')
      expect(rscBundle).not.toContain('bun:test implementation')
      expect(rscBundle).not.toContain('bun:wrap implementation')

      expect(rscBundle).toMatch(/require\(["']bun:ffi["']\)/)
      expect(rscBundle).toMatch(/require\(["']bun:jsc["']\)/)
      expect(rscBundle).toMatch(/require\(["']bun:sqlite["']\)/)
      expect(rscBundle).toMatch(/require\(["']bun:test["']\)/)
      expect(rscBundle).toMatch(/require\(["']bun:wrap["']\)/)
      expect(rscBundle).toMatch(/require\(["']bun["']\)/)
    })
  }
})

// Ported from test/e2e/app-dir/turbopack-worker-self-reference/turbopack-worker-self-reference-hmr.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// HMR only exists in dev. These cover Turbopack's HMR chunk lists, and
// webpack doesn't bundle `new Worker(new URL(...))` worker threads in server
// code.
test.describe('self-referencing workers in dev', { skip: forceGate('dev && turbopack') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/turbopack-worker-self-reference/turbopack-worker-self-reference-hmr.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // The page stays subscribed to HMR while a self-spawning worker lazily
  // compiles a worker-only module. The page's chunk list must leave the nested
  // worker's chunk list out, so page updates keep applying as HMR updates.
  test('applies page HMR updates and picks up worker edits with a self-spawning worker', async ({
    browser,
  }) => {
    await openPage(browser, next, '/hmr')
    await expect
      .poll(() => browser.locator('#hmr-marker').textContent(), { timeout: 3_000 })
      .not.toBe('')
    const marker = (await browser.locator('#hmr-marker').textContent())!

    await browser.locator('#hmr-spawn').click()
    await expect(browser.locator('#hmr-response')).toHaveText('nested:worker-before:ping|parent', {
      timeout: 3_000,
    })

    await next.patchFile('app/hmr/hmr-text.ts', (content) =>
      content!.replace('page-before', 'page-after')
    )
    await expect(browser.locator('#hmr-text')).toHaveText('page-after', { timeout: 3_000 })
    // An HMR update, not a full reload.
    await expect(browser.locator('#hmr-marker')).toHaveText(marker)

    await next.patchFile('modules/hmr-worker-only.ts', (content) =>
      content!.replace('worker-before', 'worker-after')
    )
    await expect(async () => {
      // Spawn a new worker and wait for its answer before checking it, so
      // a slow lazy compile isn't interrupted by the next attempt.
      await browser.locator('#hmr-spawn').click()
      await expect
        .poll(() => browser.locator('#hmr-response').textContent(), { timeout: 10_000 })
        .not.toBe('waiting')
      expect(await browser.locator('#hmr-response').textContent()).toBe(
        'nested:worker-after:ping|parent'
      )
    }).toPass({ timeout: 30_000, intervals: [1_000] })
    await expect(browser.locator('#hmr-marker')).toHaveText(marker)

    expect(await next.get<string>('cliOutput')).not.toContain('merged instruction')
    expect(await next.get<string>('cliOutput')).not.toContain('panicked')
  })

  // Worker thread entries are left out of the server entry's HMR chunk list.
  // Editing a module only the worker thread uses must still reach the next
  // request.
  test('picks up edits to a module only a self-spawning worker thread uses', async () => {
    expect(await next.call<string>('render', '/api/node-worker')).toBe(
      'nested:node-before:2|parent:1'
    )

    await next.patchFile('modules/node-worker-only.ts', (content) =>
      content!.replace('node-before', 'node-after')
    )
    await expect(async () => {
      expect(await next.call<string>('render', '/api/node-worker')).toBe(
        'nested:node-after:2|parent:1'
      )
    }).toPass({ timeout: 3_000 })
  })
})

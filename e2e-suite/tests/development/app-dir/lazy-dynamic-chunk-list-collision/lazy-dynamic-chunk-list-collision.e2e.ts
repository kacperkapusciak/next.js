// Ported from test/development/app-dir/lazy-dynamic-chunk-list-collision/lazy-dynamic-chunk-list-collision.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('lazy-dynamic-chunk-list-collision', { skip: forceGate('dev && turbopack') }, () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/lazy-dynamic-chunk-list-collision/lazy-dynamic-chunk-list-collision.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('renders a shared dynamic target with nested lazy imports from parallel branches', async ({
    browser,
  }) => {
    expect((await fetch(next.url + '/')).status).toBe(200)
    await openPage(browser, next, '/')
    await expect(browser.locator('[data-hydrated="true"]')).toHaveCount(2, { timeout: 3_000 })
    await overlay(browser).waitForNoRedbox()
  })
})

// Ported from test/development/next-image-new/export-config/export-config.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('next/image with output export config', () => {
  const next = createNextApp({
    source: 'test/development/next-image-new/export-config/export-config.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should error', async ({ browser }) => {
    await openPage(browser, next, '/')
    const msg =
      "Image Optimization using the default loader is not compatible with `{ output: 'export' }`."
    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(msg)
    expect(await next.get<string>('cliOutput')).toContain(msg)
  })
})

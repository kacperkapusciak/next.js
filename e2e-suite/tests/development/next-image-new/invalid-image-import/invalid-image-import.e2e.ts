// Ported from test/development/next-image-new/invalid-image-import/invalid-image-import.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('Invalid Image Import (dev)', () => {
  const next = createNextApp({
    source: 'test/development/next-image-new/invalid-image-import/invalid-image-import.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show error', async ({ browser }) => {
    await openPage(browser, next, '/')
    await overlay(browser).waitForRedbox()
    const description = await overlay(browser).getRedboxDescription()
    if (isTurbopack) {
      expect(description).toContain('Processing image failed')
    } else {
      expect(description).toContain(
        'Image import "../public/invalid.svg" is not a valid image file. The image may be corrupted or an unsupported format.'
      )
    }
    const source = await overlay(browser).getRedboxSource()
    if (isTurbopack) {
      expect(source).toContain('Processing image failed')
      expect(source).toContain('Failed to parse svg source code for image dimensions')
      expect(source).toContain('Source code does not contain a <svg> root element')
    } else {
      expect(source).toContain('./pages/index.js')
      expect(source).toContain(
        'Image import "../public/invalid.svg" is not a valid image file. The image may be corrupted or an unsupported format.'
      )
    }
  })
})

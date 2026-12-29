// Ported from test/e2e/next-image-new/default/default-invalid-props.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { logMessages } from '../image.util.ts'

// These validation errors are surfaced by the development server.
test.describe('Image Component Default Tests', { skip: forceGate('dev') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/default/default-invalid-props.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show error when string src and placeholder=blur and blurDataURL is missing', async ({
    browser,
  }) => {
    await openPage(browser, next, '/invalid-placeholder-blur')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(
      `Image with src "/test.png" has "placeholder='blur'" property but is missing the "blurDataURL" property.`
    )
  })

  test('should show error when invalid width prop', async ({ browser }) => {
    await openPage(browser, next, '/invalid-width')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(
      `Image with src "/test.jpg" has invalid "width" property. Expected a numeric value in pixels but received "100%".`
    )
  })

  test('should show error when invalid Infinity width prop', async ({ browser }) => {
    await openPage(browser, next, '/invalid-Infinity-width')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(
      `Image with src "/test.jpg" has invalid "width" property. Expected a numeric value in pixels but received "Infinity".`
    )
  })

  test('should show error when invalid height prop', async ({ browser }) => {
    await openPage(browser, next, '/invalid-height')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(
      `Image with src "/test.jpg" has invalid "height" property. Expected a numeric value in pixels but received "50vh".`
    )
  })

  test('should show missing alt error', async ({ browser }) => {
    await openPage(browser, next, '/missing-alt', { recordLogs: true })

    await overlay(browser).waitForNoRedbox()

    await expect(async () => {
      expect((await logMessages(browser)).join('\n')).toMatch(
        /Image is missing required "alt" property/gm
      )
    }).toPass({ timeout: 3_000 })
  })

  test('should show error when missing width prop', async ({ browser }) => {
    await openPage(browser, next, '/missing-width')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(
      `Image with src "/test.jpg" is missing required "width" property.`
    )
  })

  test('should show error when missing height prop', async ({ browser }) => {
    await openPage(browser, next, '/missing-height')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(
      `Image with src "/test.jpg" is missing required "height" property.`
    )
  })

  test('should show error when width prop on fill image', async ({ browser }) => {
    await openPage(browser, next, '/invalid-fill-width')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(
      `Image with src "/wide.png" has both "width" and "fill" properties.`
    )
  })

  test('should show error when CSS position changed on fill image', async ({ browser }) => {
    await openPage(browser, next, '/invalid-fill-position')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(
      `Image with src "/wide.png" has both "fill" and "style.position" properties. Images with "fill" always use position absolute - it cannot be modified.`
    )
  })

  test('should show error when static import and placeholder=blur and blurDataUrl is missing', async ({
    browser,
  }) => {
    await openPage(browser, next, '/invalid-placeholder-blur-static')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toMatch(
      /Image with src "(.*)bmp" has "placeholder='blur'" property but is missing the "blurDataURL" property/
    )
  })
})

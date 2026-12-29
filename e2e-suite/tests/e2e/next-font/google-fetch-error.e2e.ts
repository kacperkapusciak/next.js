// Ported from test/e2e/next-font/google-fetch-error.test.ts
// Sandbox: fresh
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot } from '../../../support/overlay.ts'

const mockedGoogleFontResponses = path.resolve(
  import.meta.dirname,
  '../../../../test/e2e/next-font/google-font-mocked-responses.js'
)

// Deploy mode exclusion: This suite intentionally fails the build, so there is no successful deployment to exercise.
test.describe('next/font/google fetch error', { skip: forceGate('!deploy') }, () => {
  const isDev = isNextDev

  const next = createNextApp({
    source: 'test/e2e/next-font/google-fetch-error.test.ts',
    setup: {
      files: {
        pages: fileRef('google-fetch-error/pages'),
      },
      env: {
        NEXT_FONT_GOOGLE_MOCKED_RESPONSES: mockedGoogleFontResponses,
      },
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isDev) {
    test('should use a fallback font in dev', async ({ browser }) => {
      await next.call('start')
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/')

      const ascentOverride = await browser.evaluate(
        'Array.from(document.fonts.values()).find(font => font.family.includes("Inter Fallback")).ascentOverride'
      )
      await expectInlineSnapshot(ascentOverride, `"90.44%"`)

      const descentOverride = await browser.evaluate(
        'Array.from(document.fonts.values()).find(font => font.family.includes("Inter Fallback")).descentOverride'
      )
      await expectInlineSnapshot(descentOverride, `"22.52%"`)

      const lineGapOverride = await browser.evaluate(
        'Array.from(document.fonts.values()).find(font => font.family.includes("Inter Fallback")).lineGapOverride'
      )
      await expectInlineSnapshot(lineGapOverride, `"0%"`)

      const sizeAdjust = await browser.evaluate(
        'Array.from(document.fonts.values()).find(font => font.family.includes("Inter Fallback")).sizeAdjust'
      )
      await expectInlineSnapshot(sizeAdjust, `"107.12%"`)

      expect((await next.get<string>('cliOutput')).slice(outputIndex)).toContain(
        isTurbopack
          ? 'Failed to download Inter from Google Fonts. Using a fallback font instead.'
          : 'Failed to download `Inter` from Google Fonts. Using fallback font instead.'
      )
    })
  } else {
    test('should error when not in dev', async () => {
      const error = await next.call('start').then(
        () => undefined,
        (reason: Error) => reason
      )
      // The first line is the app's own message; its output follows.
      expect(error?.message.split('\n')[0]).toContain('next build failed')
      expect(await next.get<string>('cliOutput')).toContain(
        isTurbopack
          ? 'Failed to fetch Inter from Google Fonts.'
          : 'Failed to fetch `Inter` from Google Fonts.'
      )
    })
  }
})

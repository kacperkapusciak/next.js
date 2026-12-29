// Ported from test/e2e/next-font/google-font-file-fetch-error.test.ts
// Sandbox: fresh
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const mockedGoogleFontResponses = path.resolve(
  import.meta.dirname,
  '../../../../test/e2e/next-font/google-font-mocked-responses.js'
)

// Turbopack only: with mocked responses, webpack does not download font files.
// Deploy mode exclusion: This suite intentionally fails the build, so there is no successful deployment to exercise.
test.describe(
  'next/font/google font file fetch error',
  { skip: forceGate('turbopack && !deploy') },
  () => {
    const isDev = isNextDev
    const fetchError =
      'Received response with status 404 when requesting https://fonts.gstatic.com/s/bitter/v42/does-not-exist.woff2'
    const missingModule = "Can't resolve '@vercel/turbopack-next/internal/font/google/font'"

    const next = createNextApp({
      source: 'test/e2e/next-font/google-font-file-fetch-error.test.ts',
      setup: {
        files: {
          pages: fileRef('google-font-file-fetch-error/pages'),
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
      test('should warn and render in dev', async ({ browser }) => {
        await next.call('start')
        await openPage(browser, next, '/')
        await expect(browser.locator('#bitter')).toContainText('Bitter')
        expect(await next.get<string>('cliOutput')).toContain(fetchError)
        expect(await next.get<string>('cliOutput')).not.toContain(missingModule)
      })
    } else {
      test('should report the failed fetch when not in dev', async () => {
        const error = await next.call('start').then(
          () => undefined,
          (reason: Error) => reason
        )
        // The first line is the app's own message; its output follows.
        expect(error?.message.split('\n')[0]).toContain('next build failed')
        expect(await next.get<string>('cliOutput')).toContain(fetchError)
        expect(await next.get<string>('cliOutput')).not.toContain(missingModule)
      })
    }
  }
)

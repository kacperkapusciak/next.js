// Ported from test/e2e/next-image-new/default/default-diagnostics.test.ts
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { attribute, logMessages } from '../image.util.ts'

const isReact18 = parseInt(process.env.NEXT_TEST_REACT_VERSION || '', 10) === 18

// Deploy mode exclusion: This suite reads local build artifacts that deployments do not expose.
// Image URL assertions assume local-relative `/_next/image?url=...`
// paths and access to `.next/static` on disk; deploy mode rewrites URLs
// through the Vercel hostname and has no on-disk `.next/`.
test.describe('Image Component Default Tests', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/default/default-diagnostics.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should show missing src error', async ({ browser }) => {
      await openPage(browser, next, '/missing-src', { recordLogs: true })

      await overlay(browser).waitForNoRedbox()

      await expect(async () => {
        expect((await logMessages(browser)).join('\n')).toMatch(
          /Image is missing required "src" property/gm
        )
      }).toPass({ timeout: 3_000 })
    })

    test('should show empty string src error', async ({ browser }) => {
      await openPage(browser, next, '/empty-string-src', { recordLogs: true })

      await overlay(browser).waitForNoRedbox()

      await expect(async () => {
        expect((await logMessages(browser)).join('\n')).toMatch(
          /Image is missing required "src" property/gm
        )
      }).toPass({ timeout: 3_000 })
    })

    test('should show null src error', async ({ browser }) => {
      await openPage(browser, next, '/invalid-src-null', { recordLogs: true })

      await overlay(browser).waitForNoRedbox()

      await expect(async () => {
        expect((await logMessages(browser)).join('\n')).toMatch(
          /Image is missing required "src" property/gm
        )
      }).toPass({ timeout: 3_000 })
    })

    test('should show invalid src error', async ({ browser }) => {
      await openPage(browser, next, '/invalid-src')

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'Invalid src prop (https://google.com/test.png) on `next/image`, hostname "google.com" is not configured under images in your `next.config.js`'
      )
    })

    test('should show invalid src error when protocol-relative', async ({ browser }) => {
      await openPage(browser, next, '/invalid-src-proto-relative')

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'Failed to parse src "//assets.example.com/img.jpg" on `next/image`, protocol-relative URL (//) must be changed to an absolute URL (http:// or https://)'
      )
    })

    test('should show invalid src with leading space', async ({ browser }) => {
      await openPage(browser, next, '/invalid-src-leading-space')
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'Image with src " /test.jpg" cannot start with a space or control character.'
      )
    })

    test('should show invalid src with trailing space', async ({ browser }) => {
      await openPage(browser, next, '/invalid-src-trailing-space')
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'Image with src "/test.png " cannot end with a space or control character.'
      )
    })
  } else {
    //server-only tests
    test('should not create an image folder in server/chunks', async () => {
      expect(existsSync(join(next.testDir, '.next/server/chunks/static/media'))).toBeFalsy()
    })
    test('should render as unoptimized with missing src prop', async ({ browser }) => {
      await openPage(browser, next, '/missing-src', { recordLogs: true })

      const warnings = (await browserLogs(browser)).filter((log) => log.source === 'error')

      expect(warnings).toEqual([])

      expect(await attribute(browser, '#img', 'src')).toBe(isReact18 ? '' : null)
      expect(await attribute(browser, '#img', 'srcset')).toBe(null)
      expect(await attribute(browser, '#img', 'width')).toBe('200')
      expect(await attribute(browser, '#img', 'height')).toBe('300')
    })
    test('should render as unoptimized with empty string src prop', async ({ browser }) => {
      await openPage(browser, next, '/empty-string-src', { recordLogs: true })

      const warnings = (await browserLogs(browser)).filter((log) => log.source === 'error')
      expect(warnings).toEqual([])

      expect(await attribute(browser, '#img', 'src')).toBe(isReact18 ? '' : null)
      expect(await attribute(browser, '#img', 'srcset')).toBe(null)
      expect(await attribute(browser, '#img', 'width')).toBe('200')
      expect(await attribute(browser, '#img', 'height')).toBe('300')
    })
  }
})

// Ported from test/e2e/app-dir/ppr-partial-hydration/ppr-partial-hydration.test.ts
// CASES:
// shell + no metadata
// shell + streaming metadata
// no shell + no metadata
// no shell + streaming metadata

import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// the file-patching strategy we use for synchronizing the test doesn't work
// on deployments
test.describe('PPR - partial hydration', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/ppr-partial-hydration/ppr-partial-hydration.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test.skip('only testable in production (non-deployment)', () => {})
    return
  }

  const patchMarkerFile = (run: () => Promise<void>) =>
    next.patchFile('slowComponentReady', 'marker file', run)

  for (const { description, path } of [
    {
      description: 'Static shell, no streaming metadata',
      path: '/with-shell/without-metadata',
    },
    {
      // Streaming metadata shouldn't affect streaming order, because if we have a static shell,
      // then RSC scripts (and thus hydration) don't need to wait for any HTML to be rendered.
      // I'm including it here for completeness.
      description: 'Static shell, streaming metadata',
      path: '/with-shell/with-streaming-metadata',
    },
    {
      description: 'No static shell, no streaming metadata',
      path: '/without-shell/without-metadata',
    },
    {
      // Streaming metadata is relevant, because it can affect how the HTML and RSC streams are interleaved.
      // If we have no static shell, RSC script tags won't be sent until the first SSR HTML chunk is sent.
      // Streaming metadata results in a HTML chunk, and thus it can affect this.
      description: 'No static shell, streaming metadata',
      path: '/without-shell/with-streaming-metadata',
    },
  ]) {
    test.describe(description, () => {
      test('should hydrate the shell without waiting for slow suspense boundaries', async ({
        browser,
      }) => {
        await openPage(browser, next, path, {
          waitHydration: false,
          waitUntil: 'commit', // do not wait for "load", we want to inspect the page as it streams in
        })

        // Wait for hydration without waiting for the load event. The server
        // cannot finish the response until we write the marker below.
        await browser
          .locator('#shell-hydrated[data-is-hydrated="true"]')
          .waitFor({ timeout: 10_000 })
        const fallback = browser.locator('#dynamic-fallback')
        await fallback.waitFor({ timeout: 5_000 })
        await expect(fallback).toContainText('Loading...')

        await patchMarkerFile(async () => {
          await browser
            .locator('#dynamic-hydrated[data-is-hydrated="true"]')
            .first()
            .waitFor({ timeout: 10_000 })
          await expect(browser.locator('#dynamic').first()).toHaveText(/Random value: \d+/)
          // The shell should still be hydrated after the dynamic content arrives.
          expect(
            await browser.locator('#shell-hydrated').first().getAttribute('data-is-hydrated')
          ).toBe('true')
        })

        // If the HTML and RSC streams were interleaved correctly, we shouldn't be in quirks mode
        // (we would be happen if an RSC script was sent before `<!DOCTYPE html>`)
        expect(await browser.evaluate(() => document.compatMode)).not.toBe('BackCompat')
      })

      test('should produce a valid HTML document', async () => {
        // This test is meant to check if we're interleaving the HTML and RSC streams correctly.
        // In particular, RSC script tags should never appear before the initial HTML
        // (which could happen if we e.g. have no static shell and don't wait for it to be rendered before sending them)
        const response = await fetch(next.url + path)
        expect(response.status).toBe(200)

        let body = ''
        let checkedPrefix = false
        for await (const chunk of response.body!) {
          body += Buffer.from(chunk).toString('utf-8')
          if (!checkedPrefix) {
            // The sentinel may be split across chunks, so wait for content that
            // cannot be part of it. For pages with no static shell it ends up at
            // the front and messes up the assertion, so strip it.
            if ('<!-- PPR_BOUNDARY_SENTINEL -->'.startsWith(body)) {
              continue
            }
            const trimmed = body.replace('<!-- PPR_BOUNDARY_SENTINEL -->', '')
            if (trimmed === '') {
              continue
            }
            expect(trimmed).toMatch(/^<!DOCTYPE html>/)
            checkedPrefix = true
            // Unblock the slow component so the rest of the document streams in.
            await next.patchFile('slowComponentReady', 'marker file')
          }
        }
        await next.call('deleteFile', 'slowComponentReady')

        expect(checkedPrefix).toBe(true)
        expect(body).toMatch(/<\/body><\/html>$/)
      })

      test('should display the shell without JS', async ({ browser }) => {
        // patch the marker file right away so that `load` finishes quickly
        await patchMarkerFile(async () => {
          await openPage(browser, next, path, {
            disableJavaScript: true,
            waitUntil: 'load', // Unlike the previous test, we want the page to load fully
          })

          await expect(browser.locator('#shell')).toContainText('This is a page')
          expect(await browser.locator('#shell-hydrated').getAttribute('data-is-hydrated')).toBe(
            'false'
          )

          // The dynamic content can't be inserted into the document because we disabled JS,
          // so we should only see the fallback
          const fallback = browser.locator('#dynamic-fallback')
          await fallback.waitFor({ timeout: 5_000 })
          await expect(fallback).toContainText('Loading...')
        })
      })
    })
  }
})

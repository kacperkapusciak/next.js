// Ported from test/e2e/prerendered-http-status-codes/index.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage, openPageWithResponse } from '../../../support/open.ts'

// These status assertions require production prerendering. In dev, pages are
// rendered on request and Suspense may stream a 200 before an HTTP error occurs.
test.describe('prerendered-http-status-codes', { skip: forceGate('!dev') }, () => {
  const next = createNextApp({
    source: 'test/e2e/prerendered-http-status-codes/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('returns 200 when notFound() runs after connection() inside Suspense, then shows the not-found UI', async ({
    browser,
  }) => {
    const response = await openPageWithResponse(browser, next, '/with-suspense/dynamic-not-found')

    expect(response.status()).toBe(200)
    await expect(browser.locator('#not-found')).toHaveText('This page could not be found.')
  })

  for (const boundary of ['suspense', 'root']) {
    test.describe(`HTTP error precedence with the second error caught at ${boundary}`, () => {
      async function expectResponse(
        first: string,
        second: string,
        status: number,
        location: string | null = null
      ) {
        const response = await fetch(next.url + `/precedence/${first}/${second}/${boundary}`, {
          headers: { Accept: 'text/html' },
          redirect: 'manual',
        })

        expect(response.status).toBe(status)
        expect(response.headers.get('location')).toBe(location)
        expect(response.headers.get('content-type')).toContain('text/html')
        if (boundary === 'suspense') {
          const $ = cheerio.load(await response.text())
          expect($('#precedence-layout').text()).toBe('HTTP error precedence')
          expect($('#first-fallback').text()).toBe('First fallback')
          expect($('#second-fallback').text()).toBe('Second fallback')
        }
      }

      test.each([
        ['not-found', 'unauthorized', 404],
        ['not-found', 'forbidden', 404],
        ['unauthorized', 'not-found', 401],
        ['unauthorized', 'forbidden', 401],
        ['forbidden', 'not-found', 403],
        ['forbidden', 'unauthorized', 403],
      ])('keeps the first access fallback: %s before %s', async (first, second, status) => {
        await expectResponse(first, second, status)
      })

      for (const { redirect, status } of [
        { redirect: 'redirect', status: 307 },
        { redirect: 'permanent-redirect', status: 308 },
      ]) {
        test.describe(redirect, () => {
          test.each(['not-found', 'unauthorized', 'forbidden'])(
            'overrides an earlier %s',
            async (fallback) => {
              await expectResponse(fallback, redirect, status, '/second')
            }
          )

          test.each(['not-found', 'unauthorized', 'forbidden'])(
            'takes precedence over a later %s',
            async (fallback) => {
              await expectResponse(redirect, fallback, status, '/first')
            }
          )

          test.each(['redirect', 'permanent-redirect'])(
            'keeps its status and location when followed by %s',
            async (second) => {
              await expectResponse(redirect, second, status, '/first')
            }
          )
        })
      }
    })
  }

  for (const variant of ['with-suspense', 'without-suspense']) {
    test.describe(variant, () => {
      test.each([
        { route: 'unauthorized', status: 401 },
        { route: 'forbidden', status: 403 },
        { route: 'not-found', status: 404 },
      ])('returns $status for the $route HTML response', async ({ route, status }) => {
        const response = await fetch(next.url + `/${variant}/${route}`, {
          headers: { Accept: 'text/html' },
        })

        expect(response.headers.get('content-type')).toContain('text/html')
        expect(response.status).toBe(status)
        if (variant === 'with-suspense') {
          const $ = cheerio.load(await response.text())
          expect($('#layout').text()).toBe('Shared layout')
          expect($('#suspense-fallback').text()).toBe('Loading...')
        }
      })

      test('shows the custom not-found UI in the browser', async ({ browser }) => {
        await openPage(browser, next, `/${variant}/not-found`)

        await expect(browser.locator('#not-found')).toHaveText('This page could not be found.')
        if (variant === 'with-suspense') {
          await expect(browser.locator('#layout')).toHaveText('Shared layout')
          expect(
            await browser.evaluate<boolean>(`!!document.querySelector('#suspense-fallback')`)
          ).toBe(false)
        }
      })

      test.each([
        { route: 'redirect', status: 307 },
        { route: 'permanent-redirect', status: 308 },
      ])('returns $status and location for $route', async ({ route, status }) => {
        const response = await fetch(next.url + `/${variant}/${route}`, {
          headers: { Accept: 'text/html' },
          redirect: 'manual',
        })

        expect(response.status).toBe(status)
        expect(response.headers.get('location')).toBe('/')
        if (variant === 'with-suspense') {
          const $ = cheerio.load(await response.text())
          expect($('#layout').text()).toBe('Shared layout')
          expect($('#suspense-fallback').text()).toBe('Loading...')
        }
      })
    })
  }
})

// Ported from test/development/app-dir/next-image-lcp-duplicate-src/next-image-lcp-duplicate-src.test.ts
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

const fixture = path.resolve(
  import.meta.dirname,
  '../../../../../test/development/app-dir/next-image-lcp-duplicate-src'
)

test.describe('next/image LCP warning with a duplicated src', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/next-image-lcp-duplicate-src/next-image-lcp-duplicate-src.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each(['eager', 'preload', 'priority', 'lazy'])(
    'checks the painted %s image instead of its duplicate',
    async (loading, { browser }) => {
      await openPage(browser, next, `/${loading}`, {
        recordLogs: true,
        async beforePageLoad(page) {
          await page.route(/\/_next\/image\?/, async (route) => {
            // Deliver the image only after both copies have registered their
            // metadata, without relying on a fixed image-response delay.
            await page.waitForSelector('#images[data-hydrated="true"]')
            await route.fulfill({
              path: path.join(fixture, 'public/hero.jpg'),
              contentType: 'image/jpeg',
            })
          })
        },
      })

      const lcp = await browser.evaluate(() => {
        return new Promise<{ loading: string | null; sameSrc: boolean }>((resolve) => {
          const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const image = (
                entry as PerformanceEntry & {
                  element: HTMLImageElement | null
                }
              ).element
              if (image?.id === 'hero') {
                observer.disconnect()
                resolve({
                  loading: image.getAttribute('loading'),
                  sameSrc:
                    image.src === (document.getElementById('duplicate') as HTMLImageElement).src,
                })
              }
            }
          })
          observer.observe({ type: 'largest-contentful-paint', buffered: true })
        })
      })

      expect(lcp).toEqual({
        loading: ['eager', 'lazy'].includes(loading) ? loading : null,
        sameSrc: true,
      })
      const warnings = (await browserLogs(browser)).map((log) => log.message).join('\n')
      const warning = /was detected as the Largest Contentful Paint \(LCP\)/
      if (loading === 'lazy') {
        expect(warnings).toMatch(warning)
      } else {
        expect(warnings).not.toMatch(warning)
      }
    }
  )
})

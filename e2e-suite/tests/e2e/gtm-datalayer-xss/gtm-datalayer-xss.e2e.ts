// Ported from test/e2e/gtm-datalayer-xss/gtm-datalayer-xss.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('gtm-datalayer-xss', () => {
  const next = createNextApp({
    source: 'test/e2e/gtm-datalayer-xss/gtm-datalayer-xss.test.ts',
    setup: {
      dependencies: {
        '@next/third-parties': 'workspace:*',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const payload = '</script><script>window.__xss_gtm=1</script>'

  for (const [title, basePath] of [
    ['app router', '/'],
    ['pages router', '/pages-router'],
  ]) {
    test.describe(title, () => {
      const path = `${basePath}?q=${encodeURIComponent(payload)}`

      test('does not serve the dataLayer value unescaped in the HTML document', async () => {
        const res = await fetch(next.url + path)
        const html = await res.text()
        // The raw breakout sequence must not appear anywhere in the document.
        expect(html).not.toContain(payload)
        // In particular the GTM init script must not embed it unescaped.
        const $ = cheerio.load(await (await fetch(next.url + path)).text())
        const initScript = $('script#_next-gtm-init').html() ?? ''
        expect(initScript).not.toContain('</script>')
        expect(initScript).not.toContain('window.__xss_gtm')
      })

      test('does not execute markup injected through the dataLayer value', async ({ browser }) => {
        await openPage(browser, next, path)
        // The init script is injected client-side, so wait until it ran:
        // the dataLayer feature itself keeps working and the value arrives intact.
        await expect
          .poll(() => browser.evaluate<string>('JSON.stringify(window.dataLayer)'), {
            timeout: 3000,
          })
          .toContain('</script><script>window.__xss_gtm=1</script>')
        // If the payload broke out of the inline script tag, this would be 1.
        expect(await browser.evaluate('typeof window.__xss_gtm')).toBe('undefined')
      })
    })
  }
})

// Ported from test/development/app-dir/next-image-https/next-image-https.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'

// TODO: Test didn't (or maybe) never ran in CI but it should.
test.describe('app dir - next-image (with https)', { skip: 'skipped in the source' }, () => {
  const next = createNextApp({
    source: 'test/development/app-dir/next-image-https/next-image-https.test.ts',
    setup: {
      files: fileRef('../../../e2e/app-dir/next-image'),
      startCommand: `pnpm next dev --experimental-https`,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('loads images without any errors', async ({ browser }) => {
    let failCount = 0
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        page.on('response', (response) => {
          const url = response.url()
          if (!url.includes('/_next/image')) return

          const status = response.status()

          console.log(`URL: ${url} Status: ${status}`)

          if (!response.ok()) {
            console.log(`Request failed: ${url}`)
            failCount++
          }
        })
      },
    })
    const image = browser.locator('#app-page').first()
    await image.waitFor({ timeout: 5_000 })
    const src = await image.getAttribute('src')

    if (isTurbopack) {
      await expectInlineSnapshot(
        src,
        `"/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.4813cd24.png&w=828&q=90"`
      )
    } else {
      await expectInlineSnapshot(
        src,
        `"/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.3f1a293b.png&w=828&q=90"`
      )
    }

    expect(failCount).toBe(0)
  })
})

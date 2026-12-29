// Ported from test/e2e/next-image-legacy/unoptimized/unoptimized.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const getAttribute = (browser: Browser, id: string, name: string) =>
  browser.locator(`#${id}`).getAttribute(name)

const scrollToImage = (browser: Browser, id: string) =>
  browser.evaluate((target: string) => {
    window.scrollTo(0, 0)
    document.getElementById(target)!.scrollIntoView()
    return null
  }, id)

test.describe('Unoptimized Image Tests', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-legacy/unoptimized/unoptimized.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not optimize any image', async ({ browser }) => {
    await openPage(browser, next, '/')

    expect(await getAttribute(browser, 'internal-image', 'src')).toMatch('data:')
    expect(await getAttribute(browser, 'static-image', 'src')).toMatch('data:')
    expect(await getAttribute(browser, 'external-image', 'src')).toMatch('data:')
    expect(await getAttribute(browser, 'eager-image', 'src')).toMatch(/\/test\.webp/)

    expect(await getAttribute(browser, 'internal-image', 'srcset')).toBeNull()
    expect(await getAttribute(browser, 'static-image', 'srcset')).toBeNull()
    expect(await getAttribute(browser, 'external-image', 'srcset')).toBeNull()
    expect(await getAttribute(browser, 'eager-image', 'srcset')).toBeNull()

    await expect(async () => {
      await scrollToImage(browser, 'external-image')
      expect(
        await browser.evaluate<string>(`document.getElementById("external-image").currentSrc`)
      ).toBe('https://image-optimization-test.vercel.app/test.jpg')
    }).toPass({ timeout: 3000 })

    await expect(async () => {
      await scrollToImage(browser, 'internal-image')
      expect(await getAttribute(browser, 'internal-image', 'src')).toMatch(/\/test\.png/)
    }).toPass({ timeout: 3000 })

    await expect(async () => {
      await scrollToImage(browser, 'static-image')
      expect(normalizeURL((await getAttribute(browser, 'static-image', 'src'))!)).toMatch(
        /\/_next\/static\/media\/test\.HASH\.jpg/
      )
    }).toPass({ timeout: 3000 })

    await expect(async () => {
      await scrollToImage(browser, 'external-image')
      expect(await getAttribute(browser, 'external-image', 'src')).toBe(
        'https://image-optimization-test.vercel.app/test.jpg'
      )
    }).toPass({ timeout: 3000 })

    await expect(async () => {
      await scrollToImage(browser, 'eager-image')
      expect(await getAttribute(browser, 'eager-image', 'src')).toMatch(/\/test\.webp/)
    }).toPass({ timeout: 3000 })

    expect(await getAttribute(browser, 'internal-image', 'srcset')).toBeNull()
    expect(await getAttribute(browser, 'static-image', 'srcset')).toBeNull()
    expect(await getAttribute(browser, 'external-image', 'srcset')).toBeNull()
    expect(await getAttribute(browser, 'eager-image', 'srcset')).toBeNull()
  })
})

function normalizeURL(text: string) {
  return text
    .replace(/test\.[0-9a-z_-]{4,}\.(png|jpe?g)/g, 'test.HASH.$1')
    .replace(/_next\/static\/immutable\//g, '_next/static/')
}

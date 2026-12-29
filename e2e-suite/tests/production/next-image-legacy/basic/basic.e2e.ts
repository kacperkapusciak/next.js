// Ported from test/production/next-image-legacy/basic/basic.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const emptyImage = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

/** Reads once, without retrying the value, like `elementByCss().getAttribute()`. */
async function attribute(browser: Browser, selector: string, name: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element.getAttribute(name)
}

const hasElement = (browser: Browser, selector: string) =>
  browser.evaluate((selector: string) => !!document.querySelector(selector), selector)

const scrollNear = (browser: Browser, id: string, buffer: number) =>
  browser.evaluate(
    ({ id, buffer }: { id: string; buffer: number }) => {
      const topOfImage = document.getElementById(id)!.parentElement!.offsetTop
      window.scrollTo(0, topOfImage - (window.innerHeight + buffer))
      return null
    },
    { id, buffer }
  )

async function hasPreloadLinkMatchingUrl(browser: Browser, url: string) {
  const links = await browser.evaluate(() =>
    [...document.querySelectorAll('link[rel=preload][as=image]')].map((link) => ({
      imagesrcset: link.getAttribute('imagesrcset') || '',
      href: link.getAttribute('href') || '',
    }))
  )
  for (const { imagesrcset, href } of links) {
    if (imagesrcset?.includes(url) || (!imagesrcset && href === url)) {
      return true
    }
  }
  return false
}

// The source's groups each share one page across their tests, so the file is
// one serial group and each inner group opens its page before its first test.
test.describe('Image Component Tests', { serial: true }, () => {
  const next = createNextApp({
    source: 'test/production/next-image-legacy/basic/basic.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  function runTests() {
    test('should render an image tag', async ({ browser }) => {
      expect(await hasElement(browser, 'img')).toBeTruthy()
    })
    test('should support passing through arbitrary attributes', async ({ browser }) => {
      expect(await hasElement(browser, 'img#attribute-test')).toBeTruthy()
      expect(await attribute(browser, 'img#attribute-test', 'data-demo')).toBe('demo-value')
    })
    test('should modify src with the loader', async ({ browser }) => {
      expect(await attribute(browser, '#basic-image', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg?auto=format&fit=max&w=1024&q=60'
      )
    })
    test('should correctly generate src even if preceding slash is included in prop', async ({
      browser,
    }) => {
      expect(await attribute(browser, '#preceding-slash-image', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/fooslash.jpg?auto=format&fit=max&w=1024'
      )
    })
    test('should add a srcset based on the loader', async ({ browser }) => {
      expect(await attribute(browser, '#basic-image', 'srcset')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg?auto=format&fit=max&w=480&q=60 1x, https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg?auto=format&fit=max&w=1024&q=60 2x'
      )
    })
    test('should add a srcset even with preceding slash in prop', async ({ browser }) => {
      expect(await attribute(browser, '#preceding-slash-image', 'srcset')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/fooslash.jpg?auto=format&fit=max&w=480 1x, https://next-data-api-endpoint.vercel.app/next-image-legacy/fooslash.jpg?auto=format&fit=max&w=1024 2x'
      )
    })
    test('should use imageSizes when width matches, not deviceSizes from next.config.js', async ({
      browser,
    }) => {
      expect(await attribute(browser, '#icon-image-16', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/icon.png?auto=format&fit=max&w=32'
      )
      expect(await attribute(browser, '#icon-image-16', 'srcset')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/icon.png?auto=format&fit=max&w=16 1x, https://next-data-api-endpoint.vercel.app/next-image-legacy/icon.png?auto=format&fit=max&w=32 2x'
      )
      expect(await attribute(browser, '#icon-image-32', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/icon.png?auto=format&fit=max&w=64'
      )
      expect(await attribute(browser, '#icon-image-32', 'srcset')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/icon.png?auto=format&fit=max&w=32 1x, https://next-data-api-endpoint.vercel.app/next-image-legacy/icon.png?auto=format&fit=max&w=64 2x'
      )
    })
    test('should support the unoptimized attribute', async ({ browser }) => {
      expect(await attribute(browser, '#unoptimized-image', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg'
      )
    })
    test('should not add a srcset if unoptimized attribute present', async ({ browser }) => {
      expect(await attribute(browser, '#unoptimized-image', 'srcset')).toBeFalsy()
    })
    test('should keep auto parameter if already set', async ({ browser }) => {
      expect(await attribute(browser, '#image-with-param-auto', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.png?auto=compress&fit=max&w=1024'
      )
    })
    test('should keep width parameter if already set', async ({ browser }) => {
      expect(await attribute(browser, '#image-with-param-width', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.png?auto=format&w=500&fit=max'
      )
    })
    test('should keep fit parameter if already set', async ({ browser }) => {
      expect(await attribute(browser, '#image-with-param-fit', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.png?auto=format&fit=crop&w=300&h=300'
      )
    })
  }

  function lazyLoadingTests() {
    test('should have loaded the first image immediately', async ({ browser }) => {
      expect(await attribute(browser, '#lazy-top', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy1.jpg?auto=format&fit=max&w=2000'
      )
      expect(await attribute(browser, '#lazy-top', 'srcset')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy1.jpg?auto=format&fit=max&w=1024 1x, https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy1.jpg?auto=format&fit=max&w=2000 2x'
      )
    })
    test('should not have loaded the second image immediately', async ({ browser }) => {
      expect(await attribute(browser, '#lazy-mid', 'src')).toBe(emptyImage)
      expect(await attribute(browser, '#lazy-mid', 'srcset')).toBeFalsy()
    })
    test('should pass through classes on a lazy loaded image', async ({ browser }) => {
      expect(await attribute(browser, '#lazy-mid', 'class')).toBe('exampleclass')
    })
    test('should load the second image after scrolling down', async ({ browser }) => {
      await scrollNear(browser, 'lazy-mid', 150)

      await expect(async () => {
        expect(await attribute(browser, '#lazy-mid', 'src')).toBe(
          'https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy2.jpg?auto=format&fit=max&w=1024'
        )
      }).toPass({ timeout: 3_000 })

      await expect(async () => {
        expect(await attribute(browser, '#lazy-mid', 'srcset')).toBe(
          'https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy2.jpg?auto=format&fit=max&w=480 1x, https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy2.jpg?auto=format&fit=max&w=1024 2x'
        )
      }).toPass({ timeout: 3_000 })
    })
    test('should not have loaded the third image after scrolling down', async ({ browser }) => {
      expect(await attribute(browser, '#lazy-bottom', 'src')).toBe(emptyImage)
      expect(await attribute(browser, '#lazy-bottom', 'srcset')).toBeFalsy()
    })
    test('should load the third image, which is unoptimized, after scrolling further down', async ({
      browser,
    }) => {
      await scrollNear(browser, 'lazy-bottom', 150)
      await wait(200)
      expect(await attribute(browser, '#lazy-bottom', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy3.jpg'
      )
      expect(await attribute(browser, '#lazy-bottom', 'srcset')).toBeFalsy()
    })
    test('should load the fourth image lazily after scrolling down', async ({ browser }) => {
      expect(await attribute(browser, '#lazy-without-attribute', 'src')).toBe(emptyImage)
      expect(await attribute(browser, '#lazy-without-attribute', 'srcset')).toBeFalsy()
      await scrollNear(browser, 'lazy-without-attribute', 150)
      await wait(200)
      expect(await attribute(browser, '#lazy-without-attribute', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy4.jpg?auto=format&fit=max&w=1600'
      )
      expect(await attribute(browser, '#lazy-without-attribute', 'srcset')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy4.jpg?auto=format&fit=max&w=1024 1x, https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy4.jpg?auto=format&fit=max&w=1600 2x'
      )
    })

    test('should load the fifth image eagerly, without scrolling', async ({ browser }) => {
      expect(await attribute(browser, '#eager-loading', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy5.jpg?auto=format&fit=max&w=2000'
      )
      expect(await attribute(browser, '#eager-loading', 'srcset')).toBeTruthy()
    })

    test('should load the sixth image, which has lazyBoundary property after scrolling down', async ({
      browser,
    }) => {
      expect(await attribute(browser, '#lazy-boundary', 'src')).toBe(emptyImage)
      expect(await attribute(browser, '#lazy-boundary', 'srcset')).toBeFalsy()
      await scrollNear(browser, 'lazy-boundary', 450)

      await expect(async () => {
        expect(
          await browser.evaluate(() =>
            document.querySelector('#lazy-boundary')!.getAttribute('src')
          )
        ).toBe(
          'https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy6.jpg?auto=format&fit=max&w=1600'
        )
      }).toPass({ timeout: 3_000 })

      await expect(async () => {
        expect(
          await browser.evaluate(() =>
            document.querySelector('#lazy-boundary')!.getAttribute('srcset')
          )
        ).toBe(
          'https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy6.jpg?auto=format&fit=max&w=1024 1x, https://next-data-api-endpoint.vercel.app/next-image-legacy/lazy6.jpg?auto=format&fit=max&w=1600 2x'
        )
      }).toPass({ timeout: 3_000 })
    })
  }

  test.describe('SSR Image Component Tests', () => {
    let opened = false
    test.beforeEach(async ({ browser }) => {
      if (opened) return
      opened = true
      await openPage(browser, next, '/')
    })
    runTests()

    test('should add a preload tag for a priority image', async ({ browser }) => {
      expect(
        await hasPreloadLinkMatchingUrl(
          browser,
          'https://next-data-api-endpoint.vercel.app/next-image-legacy/withpriority.png?auto=format&fit=max&w=1024&q=60'
        )
      ).toBe(true)
    })
    test('should add a preload tag for a priority image with preceding slash', async ({
      browser,
    }) => {
      expect(
        await hasPreloadLinkMatchingUrl(
          browser,
          'https://next-data-api-endpoint.vercel.app/next-image-legacy/fooslash.jpg?auto=format&fit=max&w=1024'
        )
      ).toBe(true)
    })
    test('should add a preload tag for a priority image, with arbitrary host', async ({
      browser,
    }) => {
      expect(
        await hasPreloadLinkMatchingUrl(
          browser,
          'https://next-data-api-endpoint.vercel.app/next-image-legacy/withpriority3.png'
        )
      ).toBe(true)
    })
    test('should add a preload tag for a priority image, with quality', async ({ browser }) => {
      expect(
        await hasPreloadLinkMatchingUrl(
          browser,
          'https://next-data-api-endpoint.vercel.app/next-image-legacy/withpriority.png?auto=format&fit=max&w=1024&q=60'
        )
      ).toBe(true)
    })
    test('should render image preload tags after CSS preload tags in SSR HTML', async () => {
      // This assertion checks the SSR order before React 18 client-side head
      // updates can reorder the preload links.
      const $ = cheerio.load(await (await fetch(next.url + '/')).text())
      const preloadTypes = $('link[rel="preload"]')
        .toArray()
        .map((link) => $(link).attr('as'))
      const firstImagePreloadIndex = preloadTypes.indexOf('image')
      const lastStylePreloadIndex = preloadTypes.lastIndexOf('style')

      expect(firstImagePreloadIndex).toBeGreaterThanOrEqual(0)
      expect(lastStylePreloadIndex).toBeGreaterThanOrEqual(0)
      expect(firstImagePreloadIndex).toBeGreaterThan(lastStylePreloadIndex)
    })
    test('should add data-nimg data attribute based on layout', async ({ browser }) => {
      expect(await attribute(browser, '#image-with-sizes', 'data-nimg')).toBe('responsive')
      expect(await attribute(browser, '#basic-image', 'data-nimg')).toBe('intrinsic')
    })
    test('should not pass config to custom loader prop', async ({ browser }) => {
      await openPage(browser, next, '/loader-prop')
      expect(await attribute(browser, '#loader-prop-img', 'src')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg?width=1024'
      )
      expect(await attribute(browser, '#loader-prop-img', 'srcset')).toBe(
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg?width=480 1x, https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg?width=1024 2x'
      )
    })
  })

  test.describe('Client-side Image Component Tests', () => {
    let opened = false
    test.beforeEach(async ({ browser }) => {
      if (opened) return
      opened = true
      await openPage(browser, next, '/')
      await browser.locator('#clientlink').click()
    })
    runTests()

    // FIXME: this test
    test('should NOT add a preload tag for a priority image', async ({ browser }) => {
      // A serial group takes no `test.skip(title, fn)`.
      test.skip(true, 'FIXME: skipped in the source')
      expect(
        await hasPreloadLinkMatchingUrl(
          browser,
          'https://next-data-api-endpoint.vercel.app/next-image-legacy/withpriorityclient.png?auto=format&fit=max'
        )
      ).toBe(false)
    })
    test('should only be loaded once if `sizes` is set', async ({ browser }) => {
      const numRequests = await browser.evaluate(
        () =>
          window.performance.getEntries().filter((entry) => entry.name.includes('test-sizes.jpg'))
            .length
      )

      expect(numRequests).toBe(1)
    })
    test.describe('Client-side Errors', () => {
      let patched = false
      test.beforeEach(async ({ browser }) => {
        if (patched) return
        patched = true
        await browser.evaluate(() => {
          const page = window as unknown as { gotHostError: boolean }
          page.gotHostError = false
          const origError = console.error
          window.console.error = function (this: unknown, ...args: unknown[]) {
            if ((args[0] as string).match(/Image host identifier/)) {
              page.gotHostError = true
            }
            origError.apply(this, args)
          }
          return null
        })
        await browser.locator('#errorslink').click()
      })
      test('Should not log an error when an unregistered host is used in production', async ({
        browser,
      }) => {
        const foundError = await browser.evaluate<boolean>('window.gotHostError')
        expect(foundError).toBe(false)
      })
    })
  })

  test.describe('SSR Lazy Loading Tests', () => {
    let opened = false
    test.beforeEach(async ({ browser }) => {
      if (opened) return
      opened = true
      await openPage(browser, next, '/lazy')
    })
    lazyLoadingTests()
  })

  test.describe('Client-side Lazy Loading Tests', () => {
    let opened = false
    test.beforeEach(async ({ browser }) => {
      if (opened) return
      opened = true
      await openPage(browser, next, '/')
      await browser.locator('#lazylink').click()
      await wait(500)
    })
    lazyLoadingTests()
  })
})

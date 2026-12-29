// Ported from test/e2e/app-dir/app-basic-test-suite.ts
import { setTimeout } from 'node:timers/promises'
import { stripVTControlCharacters } from 'node:util'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { NEXT_RSC_UNION_QUERY, RSC_HEADER } from 'next/dist/client/components/app-router-headers.js'
import {
  createNextApp,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, withJestState } from '../../../../support/overlay.ts'
import { readText, render$, retry } from '../../element-reads.util.ts'
import { element } from '../element.util.ts'

const { expectVaryHeaderToContain: expectVary } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const isRspack = Boolean(process.env.NEXT_RSPACK)

interface AppDirFixture {
  next: NextApp
  isNextStart: boolean
  isNextDeploy: boolean
  experimentalCompile: boolean
}

interface AppDirOptions {
  source: string
  /** The source sets `process.env.NEXT_EXPERIMENTAL_COMPILE`. */
  experimentalCompile?: boolean
}

type RenderingTestGroup = 'components' | 'loading' | 'navigation' | 'data' | 'scripts'

const expectVaryHeaderToContain = (header: string | null, fields: string[]) =>
  withJestState(() => expectVary(header, fields))

/** `check()` with assertions in its body: a try every second for 30 s. */
const check = (block: () => Promise<void>) =>
  expect(block).toPass({ timeout: 30_000, intervals: [1_000] })

/** `next.render()`. */
const render = async (next: NextApp, pathname: string) => (await fetch(next.url + pathname)).text()

/** `waitForElementByCss(selector, timeout).text()`: one read. */
const textOf = async (browser: Browser, selector: string, timeout: number) =>
  (await (await element(browser, selector, timeout)).textContent())!

/** `elementByCss(selector).click()`. */
const click = async (browser: Browser, selector: string, timeout?: number) =>
  (await element(browser, selector, timeout)).click()

/** `elementByCss(target).click().waitForElementByCss(selector).text()`. */
async function clickThenRead(browser: Browser, target: string, selector: string, timeout?: number) {
  await click(browser, target, timeout)
  return textOf(browser, selector, 10_000)
}

function setupAppDirFixture({ source, experimentalCompile = false }: AppDirOptions): AppDirFixture {
  const next = createNextApp({
    source,
    setup: {
      buildCommand: experimentalCompile ? 'pnpm compile-mode' : undefined,
      packageJson: {
        scripts: {
          'compile-mode': experimentalCompile
            ? `next build --experimental-build-mode=compile && next build --experimental-build-mode=generate-env`
            : undefined,
        },
      },
      dependencies: {
        nanoid: '4.0.1',
      },
      env: {
        NEXT_PUBLIC_TEST_ID: Date.now() + '',
      },
    },
    hostEnv: experimentalCompile ? { NEXT_EXPERIMENTAL_COMPILE: '1' } : undefined,
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
  return { next, isNextStart: !isNextDev && !isNextDeploy, isNextDeploy, experimentalCompile }
}

export function runAppDirTests(
  options: AppDirOptions,
  group: 'routing' | 'rendering',
  localRenderingGroup?: RenderingTestGroup
) {
  test.describe('app dir - basic', () => {
    const app = setupAppDirFixture(options)

    if (group === 'routing') {
      runRouteParamsTests(app)
      // Webpack dev runs these groups in separate files. Other modes keep
      // a single routing fixture, including experimental compile builds.
      if (!isNextDev || isTurbopack || isRspack) {
        runLayoutTests(app)
        runLinkTests(app)
      }
    } else {
      runRenderingTests(app, app.isNextDeploy ? undefined : localRenderingGroup)
    }
  })
}

export function registerAppDirRenderingTests(source: string, group: RenderingTestGroup) {
  runRenderingTests(setupAppDirFixture({ source }), group)
}

export function registerAppDirLayoutTests(source: string) {
  runLayoutTests(setupAppDirFixture({ source }))
}

export function registerAppDirLinkTests(source: string, group: 'links' | 'history') {
  runLinkTests(setupAppDirFixture({ source }), group)
}

function runRouteParamsTests({ next, isNextStart, experimentalCompile }: AppDirFixture) {
  if (isNextStart) {
    test('should have correct cache-control for SSR routes', async () => {
      for (const path of ['/catch-all/first', '/ssr']) {
        const res = await fetch(next.url + path)
        expect(res.status).toBe(200)
        expect(res.headers.get('Cache-Control')).toBe(
          'private, no-cache, no-store, max-age=0, must-revalidate'
        )
      }
    })
  }

  if (experimentalCompile) {
    test('should provide query for getStaticProps page correctly', async () => {
      const res = await fetch(next.url + '/ssg?hello=world')
      expect(res.status).toBe(200)

      const $ = cheerio.load(await res.text())
      expect(JSON.parse($('#query').text())).toEqual({ hello: 'world' })
    })
  }

  if (isNextStart) {
    test('should contain framework.json', async () => {
      const frameworksJson = await next.call('readJSON', '.next/diagnostics/framework.json')
      expect(frameworksJson).toEqual({
        name: 'Next.js',
        version: (
          await next.call<{ version: string }>('readJSON', 'node_modules/next/package.json')
        ).version,
      })
    })

    test('outputs correct build-diagnostics.json', async () => {
      const buildDiagnosticsJson = await next.call(
        'readJSON',
        '.next/diagnostics/build-diagnostics.json'
      )
      expect(buildDiagnosticsJson).toMatchObject({
        buildStage: 'static-generation',
        buildOptions: {},
      })
    })
  }

  if (isNextStart && !experimentalCompile) {
    test('should have correct preferredRegion values in manifest', async () => {
      const middlewareManifest = JSON.parse(
        await next.call<string>('readFile', '.next/server/middleware-manifest.json')
      )
      expect(middlewareManifest.functions['/(rootonly)/dashboard/hello/page'].regions).toEqual([
        'iad1',
        'sfo1',
      ])
      expect(middlewareManifest.functions['/dashboard/page'].regions).toEqual(['iad1'])
      expect(middlewareManifest.functions['/slow-page-no-loading/page'].regions).toEqual(['global'])

      expect(middlewareManifest.functions['/test-page/page'].regions).toEqual(['home'])

      // Inherits from the root layout.
      expect(middlewareManifest.functions['/slow-page-with-loading/page'].regions).toEqual(['sfo1'])
    })
  }

  test('should work for catch-all edge page', async () => {
    const html = await render(next, '/catch-all-edge/hello123')
    const $ = cheerio.load(html)

    expect(JSON.parse($('#params').text())).toEqual({
      slug: ['hello123'],
    })
  })

  test('should return normalized dynamic route params for catch-all edge page', async () => {
    const html = await render(next, '/catch-all-edge/a/b/c')
    const $ = cheerio.load(html)

    expect(JSON.parse($('#params').text())).toEqual({
      slug: ['a', 'b', 'c'],
    })
  })

  test('should have correct searchParams and params (server)', async () => {
    const html = await render(next, '/dynamic/category-1/id-2?query1=value2')
    const $ = cheerio.load(html)

    expect(JSON.parse($('#id-page-params').text())).toEqual({
      category: 'category-1',
      id: 'id-2',
    })
    expect(JSON.parse($('#search-params').text())).toEqual({
      query1: 'value2',
    })
  })

  test('should have correct searchParams and params (client)', async ({ browser }) => {
    await openPage(browser, next, '/dynamic-client/category-1/id-2?query1=value2')
    const html = await browser.evaluate(() => document.documentElement.innerHTML)
    const $ = cheerio.load(html)

    expect(JSON.parse($('#id-page-params').text())).toEqual({
      category: 'category-1',
      id: 'id-2',
    })
    expect(JSON.parse($('#search-params').text())).toEqual({
      query1: 'value2',
    })
  })

  for (const { path, srcPage } of [
    {
      path: '/dashboard',
      srcPage: '/dashboard/page',
    },
    {
      path: '/dynamic/category-1/id-2',
      srcPage: '/dynamic/[category]/[id]/page',
    },
    {
      path: '/dashboard/another',
      srcPage: '/(newroot)/dashboard/another/page',
    },
  ]) {
    test(`should expose app source page on window.next.__internal_src_page for ${path}`, async ({
      browser,
    }) => {
      await openPage(browser, next, path)

      await retry(async () => {
        expect(await browser.evaluate(() => (window as any).next.__internal_src_page)).toBe(srcPage)
      }, 15_000)
    })
  }

  test('should update window.next.__internal_src_page on app router transitions', async ({
    browser,
  }) => {
    await openPage(browser, next, '/dashboard')

    await retry(async () => {
      expect(await browser.evaluate(() => (window as any).next.__internal_src_page)).toBe(
        '/dashboard/page'
      )
    }, 15_000)

    await browser.evaluate(() => {
      ;(window as any).next.router.push('/dynamic/category-1/id-2')
      return null
    })
    await retry(async () => {
      expect(await browser.evaluate(() => (window as any).next.__internal_src_page)).toBe(
        '/dynamic/[category]/[id]/page'
      )
    }, 15_000)

    await browser.evaluate(() => {
      ;(window as any).next.router.push('/dashboard/another')
      return null
    })
    await retry(async () => {
      expect(await browser.evaluate(() => (window as any).next.__internal_src_page)).toBe(
        '/(newroot)/dashboard/another/page'
      )
    }, 15_000)
  })

  if (!isNextDev) {
    test('should successfully detect app route during prefetch', async ({ browser }) => {
      await openPage(browser, next, '/')

      await check(async () => {
        expect(
          await browser.evaluate(() => Object.keys((window as any).next.router.components))
        ).toContain('/dashboard')
      })

      await click(browser, 'a')
      await element(browser, '#from-dashboard', 10_000)
    })
  }

  test('should encode chunk path correctly', async ({ browser }) => {
    const requests: string[] = []
    await openPage(browser, next, '/dynamic-client/first/second', {
      beforePageLoad(page) {
        page.on('request', (req) => {
          requests.push(req.url())
        })
      },
    })

    await element(browser, '#id-page-params', 10_000)

    expect(requests).not.toEqual(expect.arrayContaining([expect.stringContaining('[category]')]))

    // Turbopack doesn't recreate the original folder structure for the output chunks
    if (!isTurbopack) {
      expect(requests).toEqual(
        // e.g. _next/static/chunks/app/dynamic-client/%5Bcategory%5D/%5Bid%5D/page-6e188d657a208f8e.js?dpl=...
        expect.arrayContaining([expect.stringMatching(/.*%5Bcategory%5D\/%5Bid%5D.*\.js/)])
      )
    }
  })

  for (const { pathname } of [
    { pathname: '/redirect-1' },
    { pathname: '/redirect-2' },
    { pathname: '/blog/old-post' },
    { pathname: '/redirect-3/some' },
    { pathname: '/redirect-4' },
    { pathname: '/redirect-4/?q=1&=' },
  ]) {
    // Jest leaves "$path" in all of these titles, and e2e needs unique ones.
    test(`should match redirects in pages correctly ${pathname}`, async ({ browser }) => {
      await openPage(browser, next, '/')

      await browser.evaluate((target: string) => {
        void (window as any).next.router.push(target)
        return null
      }, pathname)
      await expect.poll(() => browser.url(), { timeout: 30_000 }).toContain('example.vercel.sh')

      if (pathname.includes('/blog')) {
        await openPage(browser, next, '/blog/first')
        await browser.evaluate(() => ((window as any).beforeNav = 1))

        // check 5 times to ensure a reload didn't occur
        for (let i = 0; i < 5; i++) {
          await setTimeout(500)
          expect(await browser.evaluate(() => document.documentElement.innerHTML)).toContain(
            'hello from pages/blog/[slug]'
          )
          expect(await browser.evaluate(() => (window as any).beforeNav)).toBe(1)
        }
      }
    })
  }

  test('should not apply client router filter on shallow', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate(() => ((window as any).beforeNav = 1))

    await check(async () => {
      await browser.evaluate(async () => {
        await (window as any).next.router.push('/', '/redirect-1', { shallow: true })
        return null
      })
      expect(await browser.evaluate(() => window.location.pathname)).toBe('/redirect-1')
    })
    expect(await browser.evaluate(() => (window as any).beforeNav)).toBe(1)
  })

  if (isNextDev) {
    test('should not have duplicate config warnings', async () => {
      await fetch(next.url + '/')
      expect(
        stripVTControlCharacters(await next.get<string>('cliOutput')).match(
          /Experiments \(use with caution\):/g
        )!.length
      ).toBe(1)
    })
  }
}

function runLayoutTests({ next, isNextStart, isNextDeploy }: AppDirFixture) {
  if (!isNextDeploy) {
    test('should not share edge workers', async () => {
      const controller1 = new AbortController()
      const controller2 = new AbortController()
      fetch(next.url + '/slow-page-no-loading', {
        signal: controller1.signal,
      }).catch(() => {})
      fetch(next.url + '/slow-page-no-loading', {
        signal: controller2.signal,
      }).catch(() => {})

      await setTimeout(1000)
      controller1.abort()

      const controller3 = new AbortController()
      fetch(next.url + '/slow-page-no-loading', {
        signal: controller3.signal,
      }).catch(() => {})
      await setTimeout(1000)
      controller2.abort()
      controller3.abort()

      const res = await fetch(next.url + '/slow-page-no-loading')
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('hello from slow page')
      expect(await next.get<string>('cliOutput')).not.toContain(
        'A separate worker must be used for each render'
      )
    })
  }

  if (isNextStart) {
    test('should generate build traces correctly', async () => {
      const trace = JSON.parse(
        await next.call<string>(
          'readFile',
          '.next/server/app/dashboard/deployments/[id]/page.js.nft.json'
        )
      ) as { files: string[] }
      expect(trace.files.some((file) => file.endsWith('data.json'))).toBe(true)
    })
  }

  test('should use text/x-component for flight', async () => {
    const res = await fetch(next.url + `/dashboard/deployments/123?${NEXT_RSC_UNION_QUERY}`, {
      headers: {
        [RSC_HEADER]: '1',
      },
    })
    expect(res.headers.get('Content-Type')).toBe('text/x-component')
  })

  test('should use text/x-component for flight with edge runtime', async () => {
    const res = await fetch(next.url + `/dashboard?${NEXT_RSC_UNION_QUERY}`, {
      headers: {
        [RSC_HEADER]: '1',
      },
    })
    expect(res.headers.get('Content-Type')).toBe('text/x-component')
  })

  test('should return the `vary` header from edge runtime', async () => {
    const res = await fetch(next.url + '/dashboard')
    expect(res.headers.get('x-edge-runtime')).toBe('1')
    await expectVaryHeaderToContain(res.headers.get('vary'), [
      'rsc',
      'next-router-state-tree',
      'next-router-prefetch',
      'next-router-segment-prefetch',
    ])
  })

  test('should return the `vary` header from pages for flight requests', async () => {
    const res = await fetch(next.url + `/?${NEXT_RSC_UNION_QUERY}`, {
      headers: {
        [RSC_HEADER]: '1',
      },
    })
    await expectVaryHeaderToContain(res.headers.get('vary'), [
      'rsc',
      'next-router-state-tree',
      'next-router-prefetch',
      'next-router-segment-prefetch',
    ])

    if (!isNextDeploy) {
      await expectVaryHeaderToContain(res.headers.get('vary'), ['accept-encoding'])
    }
  })

  test('should pass props from getServerSideProps in root layout', async () => {
    const $ = await render$(next, '/dashboard')
    expect($('title').first().text()).toBe('hello world')
  })

  test('should serve from pages', async () => {
    const html = await render(next, '/')
    expect(html).toContain('hello from pages/index')
  })

  test('should serve dynamic route from pages', async () => {
    const html = await render(next, '/blog/first')
    expect(html).toContain('hello from pages/blog/[slug]')
  })

  test('should serve from public', async () => {
    const html = await render(next, '/hello.txt')
    expect(html).toContain('hello world')
  })

  test('should serve from app', async () => {
    const html = await render(next, '/dashboard')
    expect(html).toContain('hello from app/dashboard')
  })

  test('should ensure the </body></html> suffix is at the end of the stream', async () => {
    const html = await render(next, '/dashboard')

    // It must end with the suffix and not contain it anywhere else.
    const suffix = '</body></html>'
    expect(html.endsWith(suffix)).toBe(true)
    expect(html.slice(0, -suffix.length)).not.toContain(suffix)
  })

  if (!isNextDeploy) {
    test('should serve /index as separate page', async () => {
      const stderr: string[] = []
      await next.call('on', 'stderr', (err: string) => {
        stderr.push(err)
      })
      const html = await render(next, '/dashboard/index')
      expect(html).toContain('hello from app/dashboard/index')
      expect(stderr.some((err) => err.includes('Invalid hook call'))).toBe(false)
    })

    test('should serve polyfills for browsers that do not support modules', async () => {
      const html = await render(next, '/dashboard/index')
      expect(html).toMatch(
        isTurbopack
          ? /<script src="\/_next\/static\/(immutable\/)?chunks\/([\w-]*polyfill-nomodule|[0-9a-z_-]+)\.js(\?[^"]+)?" noModule="">/
          : /<script src="\/_next\/static\/(immutable\/)?chunks\/polyfills(-\w+)?\.js(\?[^"]+)?" noModule="">/
      )
    })
  }

  // TODO-APP: handle css modules fouc in dev
  test.skip('should handle css imports in next/dynamic correctly', async ({ browser }) => {
    await openPage(browser, next, '/dashboard/index')

    expect(
      await browser.evaluate(
        () => window.getComputedStyle(document.querySelector('#css-text-dynamic-server')!).color
      )
    ).toBe('rgb(0, 0, 255)')
    expect(
      await browser.evaluate(
        () => window.getComputedStyle(document.querySelector('#css-text-lazy')!).color
      )
    ).toBe('rgb(128, 0, 128)')
  })

  test('should include layouts when no direct parent layout', async () => {
    const $ = await render$(next, '/dashboard/integrations')
    // Should not be nested in dashboard
    expect($('h1').text()).toBe('Dashboard')
    // Should include the page text
    expect($('p').text()).toBe('hello from app/dashboard/integrations')
  })

  // TODO-APP: handle new root layout
  test.skip('should not include parent when not in parent directory with route in directory', async () => {
    const $ = await render$(next, '/dashboard/hello')
    const html = $.html()

    // new root has to provide it's own custom root layout or the default
    // is used instead
    expect(html).toContain('<html')
    expect(html).toContain('<body')
    expect($('html').hasClass('this-is-the-document-html')).toBeFalsy()
    expect($('body').hasClass('this-is-the-document-body')).toBeFalsy()

    // Should not be nested in dashboard
    expect($('h1').text()).toBeFalsy()

    // Should render the page text
    expect($('p').text()).toBe('hello from app/dashboard/rootonly/hello')
  })

  test('should use new root layout when provided', async () => {
    const $ = await render$(next, '/dashboard/another')

    // new root has to provide it's own custom root layout or the default
    // is used instead
    expect($('html').hasClass('this-is-another-document-html')).toBeTruthy()
    expect($('body').hasClass('this-is-another-document-body')).toBeTruthy()

    // Should not be nested in dashboard
    expect($('h1').text()).toBeFalsy()

    // Should render the page text
    expect($('p').text()).toBe('hello from newroot/dashboard/another')
  })

  test('should not create new root layout when nested (optional)', async () => {
    const $ = await render$(next, '/dashboard/deployments/breakdown')

    // new root has to provide it's own custom root layout or the default
    // is used instead
    expect($('html').hasClass('this-is-the-document-html')).toBeTruthy()
    expect($('body').hasClass('this-is-the-document-body')).toBeTruthy()

    // Should be nested in dashboard
    expect($('h1').text()).toBe('Dashboard')
    expect($('h2').text()).toBe('Custom dashboard')

    // Should render the page text
    expect($('p').text()).toBe('hello from app/dashboard/(custom)/deployments/breakdown')
  })

  test('should include parent document when no direct parent layout', async () => {
    const $ = await render$(next, '/dashboard/integrations')

    expect($('html').hasClass('this-is-the-document-html')).toBeTruthy()
    expect($('body').hasClass('this-is-the-document-body')).toBeTruthy()
  })

  test('should not include parent when not in parent directory', async () => {
    const $ = await render$(next, '/dashboard/changelog')
    // Should not be nested in dashboard
    expect($('h1').text()).toBeFalsy()
    // Should include the page text
    expect($('p').text()).toBe('hello from app/dashboard/changelog')
  })

  test('should serve nested parent', async () => {
    const $ = await render$(next, '/dashboard/deployments/123')
    // Should be nested in dashboard
    expect($('h1').text()).toBe('Dashboard')
    // Should be nested in deployments
    expect($('h2').text()).toBe('Deployments hello')
  })

  test('should serve dynamic parameter', async () => {
    const $ = await render$(next, '/dashboard/deployments/123')
    // Should include the page text with the parameter
    expect($('p').text()).toBe('hello from app/dashboard/deployments/[id]. ID is: 123')
  })

  // TODO-APP: fix to ensure behavior matches on deploy
  if (!isNextDeploy) {
    test('should serve page as a segment name correctly', async () => {
      const html = await render(next, '/dashboard/page')
      expect(html).toContain('hello dashboard/page!')
    })
  }

  test('should include document html and body', async () => {
    const $ = await render$(next, '/dashboard')

    expect($('html').hasClass('this-is-the-document-html')).toBeTruthy()
    expect($('body').hasClass('this-is-the-document-body')).toBeTruthy()
  })

  test('should not serve when layout is provided but no folder index', async () => {
    const res = await fetch(next.url + '/dashboard/deployments')
    expect(res.status).toBe(404)
    expect(await res.text()).toContain('This page could not be found')
  })

  // TODO-APP: do we want to make this only work for /root or is it allowed
  // to work for /pages as well?
  test.skip('should match partial parameters', async () => {
    const html = await render(next, '/partial-match-123')
    expect(html).toContain('hello from app/partial-match-[id]. ID is: 123')
  })
}

function runRewriteAndHashTests({ next }: AppDirFixture) {
  test.describe('rewrites', () => {
    // TODO-APP: rewrite url is broken
    test('should support rewrites on initial load', async ({ browser }) => {
      await openPage(browser, next, '/rewritten-to-dashboard')
      expect(await readText(browser, 'h1')).toBe('Dashboard')
      expect(await browser.url()).toBe(`${next.url}/rewritten-to-dashboard`)
    })

    test('should support rewrites on client-side navigation from pages to app with existing pages path', async ({
      browser,
    }) => {
      await fetch(next.url + '/exists-but-not-routed')
      await openPage(browser, next, '/link-to-rewritten-path')

      // Click the link.
      await check(async () => {
        await click(browser, '#link-to-rewritten-path')
        await element(browser, '#from-dashboard', 5_000)

        // Check to see that we were rewritten and not redirected.
        // TODO-APP: rewrite url is broken
        // expect(await browser.url()).toBe(`${next.url}/rewritten-to-dashboard`)

        // Check to see that the page we navigated to is in fact the dashboard.
        expect(await readText(browser, '#from-dashboard')).toBe('hello from app/dashboard')
      })
    })

    test('should support rewrites on client-side navigation', async ({ browser }) => {
      await openPage(browser, next, '/rewrites')

      // Click the link.
      await click(browser, '#link')
      await element(browser, '#from-dashboard', 10_000)

      // Check to see that we were rewritten and not redirected.
      expect(await browser.url()).toBe(`${next.url}/rewritten-to-dashboard`)

      // Check to see that the page we navigated to is in fact the dashboard.
      expect(await readText(browser, '#from-dashboard')).toBe('hello from app/dashboard')
    })
  })

  // TODO-APP: Enable in development
  ;(isNextDev ||
    // When PPR is enabled, the shared layouts re-render because we prefetch
    // from the root. This will be addressed before GA.
    process.env.__NEXT_CACHE_COMPONENTS === 'true'
    ? test.skip
    : test)(
    'should not rerender layout when navigating between routes in the same layout',
    async ({ browser }) => {
      await openPage(browser, next, '/same-layout/first')

      // Get the render id from the dom and click the first link.
      const firstRenderID = await readText(browser, '#render-id')
      await click(browser, '#link')
      await element(browser, '#second-page', 10_000)

      // Get the render id from the dom again, it should be the same!
      const secondRenderID = await readText(browser, '#render-id')
      expect(secondRenderID).toBe(firstRenderID)

      // Navigate back to the first page again by clicking the link.
      await click(browser, '#link')
      await element(browser, '#first-page', 10_000)

      // Get the render id from the dom again, it should be the same!
      const thirdRenderID = await readText(browser, '#render-id')
      expect(thirdRenderID).toBe(firstRenderID)
    }
  )

  test('should handle hash in initial url', async ({ browser }) => {
    await openPage(browser, next, '/dashboard#abc')

    // Check if hash is preserved
    expect(await browser.evaluate(() => window.location.hash)).toBe('#abc')
    await setTimeout(1000)
    // Check again to be sure as it might be timed different
    expect(await browser.evaluate(() => window.location.hash)).toBe('#abc')
  })
}

function runLinkTests(app: AppDirFixture, group?: 'links' | 'history') {
  const { next } = app
  if (group !== 'history') runRewriteAndHashTests(app)
  test.describe('<Link />', () => {
    if (group !== 'links') runHistoryTests(next)
    if (group !== 'history') runCrossRouterLinkTests(next)
  })
}

function runHistoryTests(next: NextApp) {
  test('should hard push', async ({ browser }) => {
    await openPage(browser, next, '/link-hard-push/123')

    // Click the link on the page, and verify that the history entry was
    // added.
    expect(await browser.evaluate(() => window.history.length)).toBe(2)
    await click(browser, '#link')
    await element(browser, '#render-id-456', 10_000)
    expect(await browser.evaluate(() => window.history.length)).toBe(3)

    // Go back, and redo the navigation by clicking the link.
    await browser.back()
    await click(browser, '#link')
    await element(browser, '#render-id-456', 10_000)
  })

  test('should hard replace', async ({ browser }) => {
    await openPage(browser, next, '/link-hard-replace/123')

    // Click the link on the page, and verify that the history entry was NOT
    // added.
    expect(await browser.evaluate(() => window.history.length)).toBe(2)
    await click(browser, '#link')
    await element(browser, '#render-id-456', 10_000)
    expect(await browser.evaluate(() => window.history.length)).toBe(2)

    // Navigate to the subpage, verify that the history entry was NOT added.
    await click(browser, '#link')
    await element(browser, '#render-id-123', 10_000)
    expect(await browser.evaluate(() => window.history.length)).toBe(2)

    // Navigate back again, verify that the history entry was NOT added.
    await click(browser, '#link')
    await element(browser, '#render-id-456', 10_000)
    expect(await browser.evaluate(() => window.history.length)).toBe(2)
  })

  test('should soft push', async ({ browser }) => {
    await openPage(browser, next, '/link-soft-push')

    // set a flag once the page loads so we can track if a hard nav occurred (which would reset the flag)
    await browser.evaluate(() => ((window as any).__nextSoftPushTest = 1))

    // Click the link on the page, and verify that the history entry was
    // added.
    expect(await browser.evaluate(() => window.history.length)).toBe(2)
    await click(browser, '#link')
    await element(browser, '#render-id', 10_000)
    expect(await browser.evaluate(() => window.history.length)).toBe(3)

    // Get the id on the rendered page.
    const firstID = await readText(browser, '#render-id')

    // Go back, and redo the navigation by clicking the link.
    await browser.back()
    await click(browser, '#link')

    // Get the ID again, and compare, they should be the same.
    const secondID = await readText(browser, '#render-id')

    // router cache should have invalidated the page content, so the IDs should be different
    expect(firstID).not.toBe(secondID)

    // verify that the flag is still set
    expect(await browser.evaluate(() => (window as any).__nextSoftPushTest)).toBe(1)
  })

  test('should soft replace', async ({ browser }) => {
    await openPage(browser, next, '/link-soft-replace')

    // set a flag once the page loads so we can track if a hard nav occurred (which would reset the flag)
    await browser.evaluate(() => ((window as any).__nextSoftPushTest = 1))

    // Get the render ID so we can compare it.
    const firstID = await readText(browser, '#render-id')

    // Click the link on the page, and verify that the history entry was NOT
    // added.
    expect(await browser.evaluate(() => window.history.length)).toBe(2)
    await click(browser, '#self-link')

    await retry(async () => {
      // Get the id on the rendered page.
      const secondID = await readText(browser, '#render-id')
      expect(secondID).not.toBe(firstID)

      expect(await browser.evaluate(() => window.history.length)).toBe(2)
    })

    // Navigate to the subpage, verify that the history entry was NOT added.
    await click(browser, '#subpage-link')
    await element(browser, '#back-link', 10_000)
    expect(await browser.evaluate(() => window.history.length)).toBe(2)

    // Navigate back again, verify that the history entry was NOT added.
    await click(browser, '#back-link')
    await element(browser, '#render-id', 10_000)
    expect(await browser.evaluate(() => window.history.length)).toBe(2)

    await retry(async () => {
      // Get the ID again, and compare, they should be the same.
      const thirdID = await readText(browser, '#render-id')
      expect(thirdID).not.toBe(firstID)
    })

    // verify that the flag is still set
    expect(await browser.evaluate(() => (window as any).__nextSoftPushTest)).toBe(1)
  })

  test('should be soft for back navigation', async ({ browser }) => {
    await openPage(browser, next, '/with-id')

    // Get the id on the rendered page.
    const firstID = await readText(browser, '#render-id')

    // Click the link, and go back.
    await click(browser, '#link')
    await element(browser, '#from-navigation', 10_000)
    await browser.back()

    // Get the date again, and compare, they should be the same.
    const secondID = await readText(browser, '#render-id')
    expect(firstID).toBe(secondID)
  })

  test('should be soft for forward navigation', async ({ browser }) => {
    await openPage(browser, next, '/with-id')

    // Click the link.
    await click(browser, '#link')
    await element(browser, '#from-navigation', 10_000)

    // Get the id on the rendered page.
    const firstID = await readText(browser, '#render-id')

    // Go back, then forward.
    await browser.back()
    await browser.forward()

    // Get the date again, and compare, they should be the same.
    const secondID = await readText(browser, '#render-id')
    expect(firstID).toBe(secondID)
  })
}

function runCrossRouterLinkTests(next: NextApp) {
  test('should allow linking from app page to pages page', async ({ browser }) => {
    await openPage(browser, next, '/pages-linking')

    // Click the link.
    await click(browser, '#app-link')
    expect(await textOf(browser, '#pages-link', 10_000)).toBe('To App Page')

    // Click the other link.
    await click(browser, '#pages-link')
    expect(await textOf(browser, '#app-link', 10_000)).toBe('To Pages Page')
  })

  test('should navigate to pages dynamic route from pages page if it overlaps with an app page', async ({
    browser,
  }) => {
    await fetch(next.url + '/dynamic-pages-route-app-overlap/app-dir')
    await openPage(browser, next, '/dynamic-pages-route-app-overlap')

    // Click the link.
    await check(async () => {
      await click(browser, '#pages-link')

      expect(await textOf(browser, '#app-text', 5_000)).toBe(
        'hello from app/dynamic-pages-route-app-overlap/app-dir/page'
      )

      // When refreshing the browser, the app page should be rendered
      await browser.reload()
      expect(await textOf(browser, '#app-text', 10_000)).toBe(
        'hello from app/dynamic-pages-route-app-overlap/app-dir/page'
      )
    })
  })

  test('should push to external url', async ({ browser }) => {
    await openPage(browser, next, '/link-external/push')
    expect(await browser.evaluate(() => window.history.length)).toBe(2)
    await click(browser, '#external-link')
    expect(await textOf(browser, 'h1', 10_000)).toBe('Example Domain')
    expect(await browser.evaluate(() => window.history.length)).toBe(3)
  })

  test('should replace to external url', async ({ browser }) => {
    await openPage(browser, next, '/link-external/replace')
    expect(await browser.evaluate(() => window.history.length)).toBe(2)
    await click(browser, '#external-link')
    expect(await textOf(browser, 'h1', 10_000)).toBe('Example Domain')
    expect(await browser.evaluate(() => window.history.length)).toBe(2)
  })
}

function runRenderingTests(app: AppDirFixture, group?: RenderingTestGroup) {
  const includes = (value: RenderingTestGroup) => group === undefined || group === value

  if (includes('components') || includes('loading') || includes('navigation')) {
    test.describe('server components', () => {
      if (includes('components')) runServerComponentTests(app)
      if (includes('loading')) runLoadingTests(app)
      if (includes('navigation')) runServerNavigationTests(app)
    })
  }

  if (includes('navigation')) runHmrTests(app)
  if (includes('components')) runSearchParamsTests(app)
  if (includes('navigation')) runTemplateTests(app)

  if (includes('data') || includes('navigation')) {
    test.describe('known bugs', () => {
      if (includes('data')) runReactDataTests(app)
      if (includes('navigation')) runKnownNavigationTests(app)
    })
  }

  if (includes('scripts')) runScriptTests(app)
  if (includes('data')) runLargeDataTests(app)
  if (includes('scripts')) runBootstrapTests(app)

  // Keep the compile-mode restart after the other rendering tests.
  if (group === undefined) runCompileModeTests(app)
}

function runServerComponentTests({ next }: AppDirFixture) {
  // TODO-APP: why is this not servable but /dashboard+rootonly/hello.server.js
  // should be? Seems like they both either should be servable or not
  test('should not serve .server.js as a path', async () => {
    // Without .server.js should serve
    const html = await render(next, '/should-not-serve-server')
    expect(html).toContain('hello from app/should-not-serve-server')

    // Should not serve `.server`
    const res = await fetch(next.url + '/should-not-serve-server.server')
    expect(res.status).toBe(404)
    expect(await res.text()).toContain('This page could not be found')

    // Should not serve `.server.js`
    const res2 = await fetch(next.url + '/should-not-serve-server.server.js')
    expect(res2.status).toBe(404)
    expect(await res2.text()).toContain('This page could not be found')
  })

  test('should not serve .client.js as a path', async () => {
    // Without .client.js should serve
    const html = await render(next, '/should-not-serve-client')
    expect(html).toContain('hello from app/should-not-serve-client')

    // Should not serve `.client`
    const res = await fetch(next.url + '/should-not-serve-client.client')
    expect(res.status).toBe(404)
    expect(await res.text()).toContain('This page could not be found')

    // Should not serve `.client.js`
    const res2 = await fetch(next.url + '/should-not-serve-client.client.js')
    expect(res2.status).toBe(404)
    expect(await res2.text()).toContain('This page could not be found')
  })

  test('should serve shared component', async () => {
    // Without .client.js should serve
    const html = await render(next, '/shared-component-route')
    expect(html).toContain('hello from app/shared-component-route')
  })

  test.describe('dynamic routes', () => {
    test('should only pass params that apply to the layout', async () => {
      const $ = await render$(next, '/dynamic/books/hello-world')

      expect($('#dynamic-layout-params').text()).toBe('{}')
      expect($('#category-layout-params').text()).toBe('{"category":"books"}')
      expect($('#id-layout-params').text()).toBe('{"category":"books","id":"hello-world"}')
      expect($('#id-page-params').text()).toBe('{"category":"books","id":"hello-world"}')
    })
  })

  test.describe('catch-all routes', () => {
    test('should handle optional segments', async () => {
      const params = ['this', 'is', 'a', 'test']
      const route = params.join('/')
      const $ = await render$(next, `/catch-all-optional/${route}`)
      expect($('#text').attr('data-params')).toBe(route)
    })

    test('should handle optional segments root', async () => {
      const $ = await render$(next, `/catch-all-optional`)
      expect($('#text').attr('data-params')).toBe('')
    })

    test('should handle optional catch-all segments link', async ({ browser }) => {
      await openPage(browser, next, '/catch-all-link')
      expect(await clickThenRead(browser, '#to-catch-all-optional', '#text')).toBe(
        `hello from /catch-all-optional/this/is/a/test`
      )
    })

    test('should handle required segments', async () => {
      const params = ['this', 'is', 'a', 'test']
      const route = params.join('/')
      const $ = await render$(next, `/catch-all/${route}`)
      expect($('#text').attr('data-params')).toBe(route)
      expect($('#not-a-page').text()).toBe('Not a page')

      // Components under catch-all should not be treated as route that errors during build.
      // They should be rendered properly when imported in page route.
      expect($('#widget').text()).toBe('widget')
    })

    test('should handle required segments root as not found', async () => {
      const res = await fetch(next.url + `/catch-all`)
      expect(res.status).toBe(404)
      expect(await res.text()).toContain('This page could not be found')
    })

    test('should handle catch-all segments link', async ({ browser }) => {
      await openPage(browser, next, '/catch-all-link')
      expect(await clickThenRead(browser, '#to-catch-all', '#text')).toBe(
        `hello from /catch-all/this/is/a/test`
      )
    })
  })

  test.describe('should serve client component', () => {
    test('should serve server-side', async () => {
      const $ = await render$(next, '/client-component-route')
      expect($('p').text()).toBe('hello from app/client-component-route. count: 0')
    })

    // TODO-APP: investigate hydration not kicking in on some runs
    test('should serve client-side', async ({ browser }) => {
      await openPage(browser, next, '/client-component-route')

      // After hydration count should be 1
      expect(await readText(browser, 'p')).toBe('hello from app/client-component-route. count: 1')
    })
  })

  test.describe('should include client component layout with server component route', () => {
    test('should include it server-side', async () => {
      const $ = await render$(next, '/client-nested')
      // Should not be nested in dashboard
      expect($('h1').text()).toBe('Client Nested. Count: 0')
      // Should include the page text
      expect($('p').text()).toBe('hello from app/client-nested')
    })

    test('should include it client-side', async ({ browser }) => {
      await openPage(browser, next, '/client-nested')

      // After hydration count should be 1
      expect(await readText(browser, 'h1')).toBe('Client Nested. Count: 1')

      // After hydration count should be 1
      expect(await readText(browser, 'p')).toBe('hello from app/client-nested')
    })
  })
}

function runLoadingTests({ next }: AppDirFixture) {
  test.describe('Loading', () => {
    test('should render loading.js in initial html for slow page', async () => {
      const $ = await render$(next, '/slow-page-with-loading')

      expect($('#loading').text()).toBe('Loading...')
    })

    test('should render loading.js in browser for slow page', async ({ browser }) => {
      await openPage(browser, next, '/slow-page-with-loading', {
        waitHydration: false,
      })
      // TODO-APP: `await next.browser()` causes waiting for the full page to complete streaming. At that point "Loading..." is replaced by the actual content
      // expect(await readText(browser, '#loading')).toBe('Loading...')

      expect(await readText(browser, '#slow-page-message')).toBe('hello from slow page')
    })

    test('should render loading.js in initial html for slow layout', async () => {
      const $ = await render$(next, '/slow-layout-with-loading/slow')

      expect($('#loading').text()).toBe('Loading...')
    })

    test('should render loading.js in browser for slow layout', async ({ browser }) => {
      await openPage(browser, next, '/slow-layout-with-loading/slow', {
        waitHydration: false,
      })
      // TODO-APP: `await next.browser()` causes waiting for the full page to complete streaming. At that point "Loading..." is replaced by the actual content
      // expect(await readText(browser, '#loading')).toBe('Loading...')

      expect(await readText(browser, '#slow-layout-message')).toBe('hello from slow layout')

      expect(await readText(browser, '#page-message')).toBe('Hello World')
    })

    test('should render loading.js in initial html for slow layout and page', async () => {
      const $ = await render$(next, '/slow-layout-and-page-with-loading/slow')

      expect($('#loading-layout').text()).toBe('Loading layout...')
      expect($('#loading-page').text()).toBe('Loading page...')
    })

    test('should render loading.js in browser for slow layout and page', async ({ browser }) => {
      await openPage(browser, next, '/slow-layout-and-page-with-loading/slow', {
        waitHydration: false,
      })
      // TODO-APP: `await next.browser()` causes waiting for the full page to complete streaming. At that point "Loading..." is replaced by the actual content
      // expect(await readText(browser, '#loading-layout')).toBe('Loading...')
      // expect(await readText(browser, '#loading-page')).toBe('Loading...')

      expect(await readText(browser, '#slow-layout-message')).toBe('hello from slow layout')

      expect(await readText(browser, '#slow-page-message')).toBe('hello from slow page')
    })
  })
}

function runServerNavigationTests({ next, isNextDeploy }: AppDirFixture) {
  test.describe('middleware', () => {
    for (const method of ['rewrite', 'redirect']) {
      test(`should strip internal query parameters from requests to middleware for ${method}`, async ({
        browser,
      }) => {
        await openPage(browser, next, '/internal')

        // Wait for and click the navigation element, this should trigger
        // the flight request that'll be caught by the middleware. If the
        // middleware sees any flight data on the request it'll redirect to
        // a page with an element of #failure, otherwise, we'll see the
        // element for #success.
        await click(browser, `#navigate-${method}`, 10_000)
        await expect(browser.locator('#success').first()).toHaveText(/Success/, { timeout: 30_000 })
      })
    }
  })

  test.describe('next/router', () => {
    test('should support router.back and router.forward', async ({ browser }) => {
      await openPage(browser, next, '/back-forward/1')

      const firstMessage = 'Hello from 1'
      const secondMessage = 'Hello from 2'

      expect(await readText(browser, '#message-1')).toBe(firstMessage)

      const message2 = await clickThenRead(browser, '#to-other-page', '#message-2', 10_000)
      expect(message2).toBe(secondMessage)

      const message1 = await clickThenRead(browser, '#back-button', '#message-1', 10_000)
      expect(message1).toBe(firstMessage)

      const message2Again = await clickThenRead(browser, '#forward-button', '#message-2', 10_000)
      expect(message2Again).toBe(secondMessage)
    })
  })

  test.describe('client components', () => {
    if (!isNextDeploy) {
      test('should have consistent query and params handling', async () => {
        const $ = await render$(next, '/param-and-query/params?slug=query')
        const el = $('#params-and-query')
        expect(el.attr('data-params')).toBe('params')
        expect(el.attr('data-query')).toBe('query')
      })
    }
  })
}

function runHmrTests({ next }: AppDirFixture) {
  if (isNextDev) {
    test.describe('HMR', () => {
      test('should HMR correctly for server component', async ({ browser }) => {
        const filePath = 'app/dashboard/index/page.js'
        const origContent = await next.call<string>('readFile', filePath)

        try {
          await openPage(browser, next, '/dashboard/index')
          expect(await readText(browser, 'p')).toContain('hello from app/dashboard/index')

          await next.patchFile(filePath, origContent.replace('hello from', 'swapped from'))

          await expect(browser.locator('p').first()).toHaveText(/swapped from/, { timeout: 30_000 })
        } finally {
          await next.patchFile(filePath, origContent)
        }
      })

      test('should HMR correctly for client component', async ({ browser }) => {
        const filePath = 'app/client-component-route/page.js'
        const origContent = await next.call<string>('readFile', filePath)

        try {
          await openPage(browser, next, '/client-component-route')

          const ssrInitial = await render(next, '/client-component-route')

          expect(ssrInitial).toContain('hello from app/client-component-route')

          expect(await readText(browser, 'p')).toContain('hello from app/client-component-route')

          await next.patchFile(filePath, origContent.replace('hello from', 'swapped from'))

          await expect(browser.locator('p').first()).toHaveText(/swapped from/, { timeout: 30_000 })

          const ssrUpdated = await render(next, '/client-component-route')
          expect(ssrUpdated).toContain('swapped from')

          await next.patchFile(filePath, origContent)

          await expect(browser.locator('p').first()).toHaveText(/hello from/, { timeout: 30_000 })
          expect(await render(next, '/client-component-route')).toContain('hello from')
        } finally {
          await next.patchFile(filePath, origContent)
        }
      })

      // TODO: investigate flakey behavior with this test case
      test.skip('should HMR correctly when changing the component type', async ({ browser }) => {
        const filePath = 'app/dashboard/page/page.jsx'
        const origContent = await next.call<string>('readFile', filePath)

        try {
          await openPage(browser, next, '/dashboard/page')

          expect(await readText(browser, 'p')).toContain('hello dashboard/page!')

          // Test HMR with server component
          await next.patchFile(
            filePath,
            origContent.replace(
              'hello dashboard/page!',
              'hello dashboard/page in server component!'
            )
          )
          await expect(browser.locator('p').first()).toHaveText(/in server component/, {
            timeout: 30_000,
          })

          // Change to client component
          await next.patchFile(
            filePath,
            origContent
              .replace("// 'use client'", "'use client'")
              .replace('hello dashboard/page!', 'hello dashboard/page in client component!')
          )
          await expect(browser.locator('p').first()).toHaveText(/in client component/, {
            timeout: 30_000,
          })

          // Change back to server component
          await next.patchFile(
            filePath,
            origContent.replace(
              'hello dashboard/page!',
              'hello dashboard/page in server component2!'
            )
          )
          await expect(browser.locator('p').first()).toHaveText(/in server component2/, {
            timeout: 30_000,
          })

          // Change to client component again
          await next.patchFile(
            filePath,
            origContent
              .replace("// 'use client'", "'use client'")
              .replace('hello dashboard/page!', 'hello dashboard/page in client component2!')
          )
          await expect(browser.locator('p').first()).toHaveText(/in client component2/, {
            timeout: 30_000,
          })
        } finally {
          await next.patchFile(filePath, origContent)
        }
      })
    })
  }
}

function runSearchParamsTests({ next }: AppDirFixture) {
  test.describe('searchParams prop', () => {
    test.describe('client component', () => {
      test('should have the correct search params', async () => {
        const $ = await render$(next, '/search-params-prop?first=value&second=other%20value&third')
        const el = $('#params')
        expect(el.attr('data-param-first')).toBe('value')
        expect(el.attr('data-param-second')).toBe('other value')
        expect(el.attr('data-param-third')).toBe('')
        expect(el.attr('data-param-not-real')).toBe('N/A')
      })

      test('should have the correct search params on rewrite', async () => {
        const $ = await render$(next, '/search-params-prop-rewrite')
        const el = $('#params')
        expect(el.attr('data-param-first')).toBe('value')
        expect(el.attr('data-param-second')).toBe('other value')
        expect(el.attr('data-param-third')).toBe('')
        expect(el.attr('data-param-not-real')).toBe('N/A')
      })

      test('should have the correct search params on middleware rewrite', async () => {
        const $ = await render$(next, '/search-params-prop-middleware-rewrite')
        const el = $('#params')
        expect(el.attr('data-param-first')).toBe('value')
        expect(el.attr('data-param-second')).toBe('other value')
        expect(el.attr('data-param-third')).toBe('')
        expect(el.attr('data-param-not-real')).toBe('N/A')
      })
    })

    test.describe('server component', () => {
      test('should have the correct search params', async () => {
        const $ = await render$(
          next,
          '/search-params-prop/server?first=value&second=other%20value&third'
        )
        const el = $('#params')
        expect(el.attr('data-param-first')).toBe('value')
        expect(el.attr('data-param-second')).toBe('other value')
        expect(el.attr('data-param-third')).toBe('')
        expect(el.attr('data-param-not-real')).toBe('N/A')
      })

      test('should have the correct search params on rewrite', async () => {
        const $ = await render$(next, '/search-params-prop-server-rewrite')
        const el = $('#params')
        expect(el.attr('data-param-first')).toBe('value')
        expect(el.attr('data-param-second')).toBe('other value')
        expect(el.attr('data-param-third')).toBe('')
        expect(el.attr('data-param-not-real')).toBe('N/A')
      })

      test('should have the correct search params on middleware rewrite', async () => {
        const $ = await render$(next, '/search-params-prop-server-middleware-rewrite')
        const el = $('#params')
        expect(el.attr('data-param-first')).toBe('value')
        expect(el.attr('data-param-second')).toBe('other value')
        expect(el.attr('data-param-third')).toBe('')
        expect(el.attr('data-param-not-real')).toBe('N/A')
      })
    })
  })
}

function runTemplateTests({ next }: AppDirFixture) {
  test.describe('template component', () => {
    test('should render the template that holds state in a client component and reset on navigation', async ({
      browser,
    }) => {
      await openPage(browser, next, '/template/clientcomponent')
      expect(await readText(browser, 'h1')).toBe('Template 0')
      await click(browser, 'button')
      expect(await readText(browser, 'h1')).toBe('Template 1')

      await click(browser, '#link')
      await element(browser, '#other-page', 10_000)

      expect(await readText(browser, 'h1')).toBe('Template 0')
      await click(browser, 'button')
      expect(await readText(browser, 'h1')).toBe('Template 1')

      await click(browser, '#link')
      await element(browser, '#page', 10_000)

      expect(await readText(browser, 'h1')).toBe('Template 0')
    })

    // TODO-APP: disable failing test and investigate later
    ;(isNextDev ||
      // When PPR is enabled, the shared layouts re-render because we prefetch
      // from the root. This will be addressed before GA.
      process.env.__NEXT_CACHE_COMPONENTS === 'true'
      ? test.skip
      : test)(
      'should render the template that is a server component and rerender on navigation',
      async ({ browser }) => {
        await openPage(browser, next, '/template/servercomponent')
        expect(await readText(browser, 'h1')).toMatch(/^Template/)

        const currentTime = await readText(browser, '#performance-now')

        await click(browser, '#link')
        await element(browser, '#other-page', 10_000)

        expect(await readText(browser, 'h1')).toMatch(/^Template/)

        // template should rerender on navigation even when it's a server component
        expect(await readText(browser, '#performance-now')).toBe(currentTime)

        await click(browser, '#link')
        await element(browser, '#page', 10_000)

        expect(await readText(browser, '#performance-now')).toBe(currentTime)
      }
    )
  })
}

function runReactDataTests({ next }: AppDirFixture) {
  test.describe('should support React cache', () => {
    test('server component', async ({ browser }) => {
      await openPage(browser, next, '/react-cache/server-component')
      const val1 = await readText(browser, '#value-1')
      const val2 = await readText(browser, '#value-2')
      expect(val1).toBe(val2)
    })

    test('server component client-navigation', async ({ browser }) => {
      await openPage(browser, next, '/react-cache')

      await click(browser, '#to-server-component')
      await element(browser, '#value-1', 10_000)
      const val1 = await readText(browser, '#value-1')
      const val2 = await readText(browser, '#value-2')
      expect(val1).toBe(val2)
    })

    test('client component', async ({ browser }) => {
      await openPage(browser, next, '/react-cache/client-component')
      const val1 = await readText(browser, '#value-1')
      const val2 = await readText(browser, '#value-2')
      // React.cache is not supported in client components.
      expect(val1).not.toBe(val2)
    })

    test('client component client-navigation', async ({ browser }) => {
      await openPage(browser, next, '/react-cache')

      await click(browser, '#to-client-component')
      await element(browser, '#value-1', 10_000)
      const val1 = await readText(browser, '#value-1')
      const val2 = await readText(browser, '#value-2')
      // React.cache is not supported in client components.
      expect(val1).not.toBe(val2)
    })

    test('middleware overriding headers', async ({ browser }) => {
      await openPage(browser, next, '/searchparams-normalization-bug')
      await browser.evaluate(() => ((window as any).didFullPageTransition = 'no'))
      expect(await readText(browser, '#header-empty')).toBe('Header value: empty')
      expect(await clickThenRead(browser, '#button-a', '#header-a')).toBe('Header value: a')
      expect(await clickThenRead(browser, '#button-b', '#header-b')).toBe('Header value: b')
      expect(await clickThenRead(browser, '#button-c', '#header-c')).toBe('Header value: c')
      expect(await browser.evaluate(() => (window as any).didFullPageTransition)).toBe('no')
    })
  })

  test.describe('should support React fetch instrumentation', () => {
    test('server component', async ({ browser }) => {
      // trigger compilation of 404 here first.
      // Any other page being compiled between refresh of a page would get us fresh modules i.e. not catch previous regressions where we restored the wrong fetch.
      await openPage(browser, next, '/_not-found')
      await openPage(browser, next, '/react-fetch/server-component')
      const val1 = await readText(browser, '#value-1')
      const val2 = await readText(browser, '#value-2')
      expect(val1).toBe(val2)

      await browser.reload()

      const val1AfterRefresh = await readText(browser, '#value-1')
      const val2AfterRefresh = await readText(browser, '#value-2')
      expect(val1AfterRefresh).toBe(val2AfterRefresh)
    })

    test('server component client-navigation', async ({ browser }) => {
      await openPage(browser, next, '/react-fetch')

      await click(browser, '#to-server-component')
      await element(browser, '#value-1', 10_000)
      const val1 = await readText(browser, '#value-1')
      const val2 = await readText(browser, '#value-2')

      // TODO: enable when fetch cache is enabled in dev
      if (!isNextDev) {
        expect(val1).toBe(val2)
      }
    })

    // TODO-APP: React doesn't have fetch deduping for client components yet.
    test.skip('client component', async ({ browser }) => {
      await openPage(browser, next, '/react-fetch/client-component')
      const val1 = await readText(browser, '#value-1')
      const val2 = await readText(browser, '#value-2')
      expect(val1).toBe(val2)
    })

    // TODO-APP: React doesn't have fetch deduping for client components yet.
    test.skip('client component client-navigation', async ({ browser }) => {
      await openPage(browser, next, '/react-fetch')

      await click(browser, '#to-client-component')
      await element(browser, '#value-1', 10_000)
      const val1 = await readText(browser, '#value-1')
      const val2 = await readText(browser, '#value-2')
      expect(val1).toBe(val2)
    })
  })
}

function runKnownNavigationTests({ next }: AppDirFixture) {
  test('should not share flight data between requests', async () => {
    const fetches = await Promise.all(
      [...new Array(5)].map(() => render(next, '/loading-bug/electronics'))
    )

    for (const text of fetches) {
      const $ = cheerio.load(text)
      expect($('#category-id').text()).toBe('electronicsabc')
    }
  })
  test('should handle router.refresh without resetting state', async ({ browser }) => {
    await openPage(browser, next, '/navigation/refresh/navigate-then-refresh-bug')
    // Navigate to the page
    await click(browser, '#to-route')
    // Wait for new page to be loaded, then click the refresh button to trigger a refresh
    await click(browser, '#refresh-page', 10_000)

    // Wait for element that is shown when refreshed and verify text
    expect(await textOf(browser, '#refreshed', 10_000)).toBe('Refreshed page successfully!')

    expect(
      await browser.evaluate(
        () => window.getComputedStyle(document.querySelector('h1')!).backgroundColor
      )
    ).toBe('rgb(34, 139, 34)')
  })
  test('should handle as on next/link', async ({ browser }) => {
    await openPage(browser, next, '/link-with-as')
    expect(await clickThenRead(browser, '#link-to-info-123', '#message')).toBe(
      `hello from app/dashboard/deployments/info/[id]. ID is: 123`
    )
  })
  test('should handle next/link back to initially loaded page', async ({ browser }) => {
    await openPage(browser, next, '/linking/about')
    expect(await clickThenRead(browser, 'a[href="/linking"]', '#home-page')).toBe(`Home page`)

    expect(await clickThenRead(browser, 'a[href="/linking/about"]', '#about-page')).toBe(
      `About page`
    )
  })
  test('should not do additional pushState when already on the page', async ({ browser }) => {
    await openPage(browser, next, '/linking/about')
    const goToLinkingPage = async () => {
      expect(await clickThenRead(browser, 'a[href="/linking"]', '#home-page')).toBe(`Home page`)
    }

    await goToLinkingPage()
    await setTimeout(1000)
    await goToLinkingPage()
    await setTimeout(1000)
    await goToLinkingPage()
    await setTimeout(1000)

    await browser.back()
    expect(await textOf(browser, '#about-page', 2_000)).toBe(`About page`)
  })
}

function runScriptTests({ next, isNextDeploy }: AppDirFixture) {
  test.describe('next/script', () => {
    if (!isNextDeploy) {
      test('should support next/script and render in correct order', async ({ browser }) => {
        await openPage(browser, next, '/script')

        // Wait for lazyOnload scripts to be ready.
        await check(async () => {
          expect(await browser.evaluate(() => (window as any)._script_order)).toEqual([
            1,
            1.5,
            2,
            2.5,
            'render',
            3,
            4,
          ])
        })
      })

      test('should pass on extra props for beforeInteractive scripts with a src prop', async ({
        browser,
      }) => {
        await openPage(browser, next, '/script')

        const foundProps = await browser.evaluate(() =>
          document.querySelector('#script-with-src-noop-test')!.getAttribute('data-extra-prop')
        )

        expect(foundProps).toBe('script-with-src')
      })

      test('should pass on extra props for beforeInteractive scripts without a src prop', async ({
        browser,
      }) => {
        await openPage(browser, next, '/script')

        const foundProps = await browser.evaluate(() =>
          document
            .querySelector('#script-without-src-noop-test-dangerouslySetInnerHTML')!
            .getAttribute('data-extra-prop')
        )

        expect(foundProps).toBe('script-without-src')
      })
    }

    test('should insert preload tags for beforeInteractive and afterInteractive scripts', async () => {
      const html = await render(next, '/script')
      const $ = cheerio.load(html)

      const scriptPreloads = $('link[rel="preload"][as="script"][href^="/test"]')
      const expectedHrefs = new Set(['/test1.js', '/test2.js', '/test3.js'])
      expect(scriptPreloads.length).toBe(3)
      scriptPreloads.each((_, el) => {
        expect(expectedHrefs.has(el.attribs.href)).toBe(true)
        expectedHrefs.delete(el.attribs.href)
      })

      // test4.js has lazyOnload which doesn't need to be preloaded
      const lazyPreloads = $('link[rel="preload"][as="script"][href="/test4.js"]')
      expect(lazyPreloads.length).toBe(0)
    })

    test('should load stylesheets for next/scripts', async () => {
      const html = await render(next, '/script')
      const $ = cheerio.load(html)

      expect($('link[href="/style3.css"]').length).toBe(1)
      expect($('link[href="/style1a.css"]').length).toBe(1)
      expect($('link[href="/style1b.css"]').length).toBe(1)
    })

    test('should pass `nonce`', async ({ browser }) => {
      const html = await render(next, '/script-nonce')
      const $ = cheerio.load(html)
      const scripts = $('script, link[rel="preload"][as="script"]')

      scripts.each((_, element) => {
        expect(element.attribs.nonce).toBeTruthy()
      })

      if (!isNextDev) {
        // Fails in dev due to CSP header
        await openPage(browser, next, '/script-nonce')
        await retry(async () => {
          await click(browser, '#get-order')
          const order = JSON.parse(await readText(browser, '#order'))
          expect(order).toEqual([2, 1])
        })
      }
    })

    test('should pass manual `nonce`', async ({ browser }) => {
      const html = await render(next, '/script-manual-nonce')
      const $ = cheerio.load(html)
      let scripts = $('script, link[rel="preload"][as="script"]')

      scripts = scripts.filter((_, element) =>
        (element.attribs.src || element.attribs.href)?.startsWith('/test')
      )

      expect(scripts.length).toBeGreaterThan(0)

      scripts.each((_, element) => {
        expect(element.attribs.nonce).toBeTruthy()
      })

      await openPage(browser, next, '/script-manual-nonce')
      await retry(async () => {
        await click(browser, '#get-order')
        const order = JSON.parse(await readText(browser, '#order'))
        expect(order).toEqual([2, 1])
      })
    })

    test('should pass manual `nonce` pages', async ({ browser }) => {
      const html = await render(next, '/pages-script-manual-nonce')
      const $ = cheerio.load(html)
      let scripts = $('script, link[rel="preload"][as="script"]')

      scripts = scripts.filter((_, element) =>
        (element.attribs.src || element.attribs.href)?.startsWith('/test')
      )

      expect(scripts.length).toBeGreaterThan(0)

      scripts.each((_, element) => {
        expect(element.attribs.nonce).toBeTruthy()
      })

      await openPage(browser, next, '/pages-script-manual-nonce')
      await retry(async () => {
        await click(browser, '#get-order')
        const order = JSON.parse(await readText(browser, '#order'))
        expect(order).toEqual([2, 1])
      })
    })

    test('should pass nonce when using next/font', async () => {
      const html = await render(next, '/script-nonce/with-next-font')
      const $ = cheerio.load(html)
      const scripts = $('script, link[rel="preload"][as="script"]')

      scripts.each((_, element) => {
        expect(element.attribs.nonce).toBeTruthy()
      })
    })
  })
}

function runLargeDataTests({ next }: AppDirFixture) {
  test.describe('data fetch with response over 16KB with chunked encoding', () => {
    test('should load page when fetching a large amount of data', async ({ browser }) => {
      await openPage(browser, next, '/very-large-data-fetch')
      expect(await textOf(browser, '#done', 10_000)).toBe('Hello world')
      expect(await readText(browser, 'p')).toBe('item count 128000')
    })
  })
}

function runBootstrapTests({ next }: AppDirFixture) {
  test.describe('bootstrap scripts', () => {
    test('should only bootstrap with one script, prinitializing the rest', async () => {
      const html = await render(next, '/bootstrap')
      const $ = cheerio.load(html)

      // We assume a minimum of 2 scripts, webpack runtime + main-app
      expect($('script[async]').length).toBeGreaterThan(1)
      expect($('body').find('script[async]').length).toBe(1)
    })

    // This test is here to ensure that we don't accidentally turn CSP off
    // for the prod version.
    test('should successfully bootstrap even when using CSP', async ({ browser }) => {
      // This path has a nonce applied in middleware
      await openPage(browser, next, '/bootstrap/with-nonce')
      const response = await fetch(next.url + '/bootstrap/with-nonce')
      // We expect this page to response with CSP headers requiring a nonce for scripts
      expect(response.headers.get('content-security-policy')).toEqual(
        isNextDev
          ? "script-src 'nonce-my-random-nonce' 'strict-dynamic' 'unsafe-eval';"
          : "script-src 'nonce-my-random-nonce' 'strict-dynamic';"
      )
      // We expect to find the updated text which demonstrates our app
      // was able to bootstrap successfully (scripts run)
      await retry(async () => {
        expect(await readText(browser, '#val')).toEqual('[[updated]]')
      })
    })
  })
}

function runCompileModeTests({ next, experimentalCompile }: AppDirFixture) {
  // this one comes at the end to not change behavior from above
  // assertions with compile mode specifically
  // consider breaking out into separate fixture if we expand this any more
  if (experimentalCompile) {
    test('should run generate command correctly', async ({ browser }) => {
      await next.call('stop')

      // The source sets `next.buildCommand` to this command. The app's build
      // command runs this script, which is its only use from here on.
      const packageJson = JSON.parse(await next.call<string>('readFile', 'package.json'))
      packageJson.scripts['compile-mode'] = 'next build --experimental-build-mode=generate'
      await next.patchFile('package.json', JSON.stringify(packageJson, null, 2))
      await next.call('start')
      const env = await next.get<{ NEXT_PUBLIC_TEST_ID: string }>('env')

      await openPage(browser, next, '/')

      expect(await readText(browser, '#my-env')).toBe(env.NEXT_PUBLIC_TEST_ID)
      expect(await readText(browser, '#my-other-env')).toBe(`${env.NEXT_PUBLIC_TEST_ID}-suffix`)

      await openPage(browser, next, '/dashboard/deployments/123')

      expect(await readText(browser, '#my-env')).toBe(env.NEXT_PUBLIC_TEST_ID)
      expect(await readText(browser, '#my-other-env')).toBe(`${env.NEXT_PUBLIC_TEST_ID}-suffix`)
    })
  }
}

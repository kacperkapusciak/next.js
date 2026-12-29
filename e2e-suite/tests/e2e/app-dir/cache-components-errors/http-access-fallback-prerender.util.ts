// Ported from test/e2e/app-dir/cache-components-errors/http-access-fallback-prerender.util.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, expectInlineSnapshot } from '../../../../support/overlay.ts'
import { retry } from '../../element-reads.util.ts'
import { getPrerenderOutput } from './utils.util.ts'

export function runHttpAccessFallbackPrerenderTests(
  source: string,
  prerenderVariant: 'debug' | 'standard'
) {
  const next = createNextApp({
    source,
    setup: { files: fileRef('fixtures/http-access-fallback-prerender'), skipStart: !isNextDev },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

  let cliOutputLength: number

  test.beforeEach(async () => {
    cliOutputLength = (await next.get<string>('cliOutput')).length
  })

  test.afterEach(async () => {
    if (isNextStart) {
      await next.call('stop')
    }
  })

  const isDebugPrerender = prerenderVariant === 'debug'
  const buildVariant = isDebugPrerender
    ? 'Build With --debug-prerender'
    : 'Build Without --debug-prerender'

  test.describe(isNextDev ? 'Dev' : buildVariant, () => {
    test.beforeAll(async () => {
      if (isNextStart) {
        const args = ['--experimental-build-mode', 'compile']

        if (isDebugPrerender) {
          args.push('--debug-prerender')
        }

        await next.call('build', { args })
      }
    })

    const prerender = async (pathname: string) => {
      const args = [
        '--experimental-build-mode',
        'generate',
        '--debug-build-paths',
        `app${pathname}/page.tsx`,
      ]

      if (isDebugPrerender) {
        args.push('--debug-prerender')
      }

      await next.call('build', { args })
    }

    const buildPath = async (pathname: string) => {
      const args = ['--debug-build-paths', `app${pathname}/page.tsx`]

      if (isDebugPrerender) {
        args.push('--debug-prerender')
      }

      await next.call('build', { args })
    }

    const expectStaticRouteArtifacts = async (route: string, status = 404) => {
      const meta = JSON.parse(await next.call<string>('readFile', `.next/server/app/${route}.meta`))

      expect(await next.call<string>('readFile', `.next/server/app/${route}.html`)).toEqual(
        expect.any(String)
      )
      expect(meta.status).toBe(status)
      expect(meta.postponed).toBeUndefined()
      expect(meta.segmentPaths).toContain('/_tree')
      expect(
        await next.call<string>('readFile', `.next/server/app/${route}.segments/_tree.segment.rsc`)
      ).toEqual(expect.any(String))
    }

    const expectPartiallyStaticErrorArtifacts = async (route: string, status = 404) => {
      const meta = JSON.parse(await next.call<string>('readFile', `.next/server/app/${route}.meta`))

      expect(await next.call<string>('readFile', `.next/server/app/${route}.html`)).toEqual(
        expect.any(String)
      )
      expect(meta.status).toBe(status)
      expect(meta.postponed).toEqual(expect.any(String))
      expect(meta.segmentPaths).toContain('/_tree')
      expect(
        await next.call<string>('readFile', `.next/server/app/${route}.segments/_tree.segment.rsc`)
      ).toEqual(expect.any(String))
    }

    test.describe('notFound()', () => {
      const pagePath = '/not-found/[slug]'
      const visitUrl = '/not-found/not-found'

      if (isNextDev) {
        test('should show a collapsed redbox when not-found.tsx uses useSearchParams without Suspense', async ({
          browser,
        }) => {
          await openPage(browser, next, visitUrl)

          await expectCollapsedRedbox(browser, `"Redbox did not open."`)
        })
      } else {
        test('should skip static shell validation during fallback recovery', async () => {
          await prerender(pagePath)

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: !isDebugPrerender }
          )

          await expectInlineSnapshot(output, `""`)
          await expectStaticRouteArtifacts('not-found/not-found')
        })
      }
    })

    test.describe('notFound() with root client params during recovery', () => {
      const pagePath = '/not-found-use-params/[slug]'

      if (!isNextDev) {
        test('should fall through from the resume-abort recovery and emit static artifacts', async () => {
          await prerender(pagePath)

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: !isDebugPrerender }
          )

          await expectInlineSnapshot(output, `""`)
          await expectStaticRouteArtifacts('not-found-use-params/not-found')
        })
      }
    })

    test.describe('notFound() with dynamic metadata and viewport', () => {
      const pagePath = '/not-found-dynamic-head/[slug]'

      if (!isNextDev) {
        test('should allow fallback recovery when the route opts out of static shell validation', async ({
          browser,
        }) => {
          await prerender(pagePath)

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: !isDebugPrerender }
          )

          await expectInlineSnapshot(output, `""`)
          await expectPartiallyStaticErrorArtifacts('not-found-dynamic-head/not-found')
          const prerenderedHtml = await next.call<string>(
            'readFile',
            '.next/server/app/not-found-dynamic-head/not-found.html'
          )
          expect(prerenderedHtml).not.toContain('not-found metadata marker')
          expect(prerenderedHtml).not.toContain('metadata from not-found.tsx')
          expect(prerenderedHtml).not.toContain('#123456')

          await next.call('start', { skipBuild: true })
          await openPage(browser, next, '/not-found-dynamic-head/not-found')

          await retry(async () => {
            const head = await browser.evaluate(() => {
              return {
                title: document.title,
                description:
                  document.querySelector('meta[name="description"]')?.getAttribute('content') ??
                  null,
                themeColors: Array.from(document.querySelectorAll('meta[name="theme-color"]')).map(
                  (meta) => meta.getAttribute('content')
                ),
              }
            })

            expect(head.title).toBe('not-found metadata marker')
            expect(head.description).toBe('metadata from not-found.tsx')
            expect(head.themeColors).toContain('#123456')
            expect(head.themeColors).not.toContain('black')
          })
        })
      }
    })

    test.describe('notFound() with static RSC data', () => {
      const pagePath = '/not-found-static-flight/[slug]'

      if (!isNextDev) {
        test('should preserve the original static Flight data during recovery', async () => {
          await prerender(pagePath)

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: !isDebugPrerender }
          )

          await expectInlineSnapshot(output, `""`)
          await expectStaticRouteArtifacts('not-found-static-flight/not-found')
        })
      }
    })

    test.describe('notFound() with dynamic RSC data', () => {
      const pagePath = '/not-found-dynamic-flight/[slug]'

      if (!isNextDev) {
        test('should preserve the original dynamic Flight data during recovery', async () => {
          await prerender(pagePath)

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: !isDebugPrerender }
          )

          await expectInlineSnapshot(output, `""`)
          await expectPartiallyStaticErrorArtifacts('not-found-dynamic-flight/not-found')
        })
      }
    })

    test.describe('forbidden()', () => {
      const pagePath = '/forbidden/[slug]'
      const visitUrl = '/forbidden/forbidden'

      if (isNextDev) {
        test('should show a collapsed redbox when forbidden.tsx uses useSearchParams without Suspense', async ({
          browser,
        }) => {
          await openPage(browser, next, visitUrl)

          await expectCollapsedRedbox(browser, `"Redbox did not open."`)
        })
      } else {
        test('should skip static shell validation during fallback recovery', async () => {
          await prerender(pagePath)

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: !isDebugPrerender }
          )

          await expectInlineSnapshot(output, `""`)
          await expectStaticRouteArtifacts('forbidden/forbidden', 403)
        })
      }
    })

    test.describe('unauthorized()', () => {
      const pagePath = '/unauthorized/[slug]'
      const visitUrl = '/unauthorized/unauthorized'

      if (isNextDev) {
        test('should show a collapsed redbox when unauthorized.tsx uses useSearchParams without Suspense', async ({
          browser,
        }) => {
          await openPage(browser, next, visitUrl)

          await expectCollapsedRedbox(browser, `"Redbox did not open."`)
        })
      } else {
        test('should skip static shell validation during fallback recovery', async () => {
          await prerender(pagePath)

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: !isDebugPrerender }
          )

          await expectInlineSnapshot(output, `""`)
          await expectStaticRouteArtifacts('unauthorized/unauthorized', 401)
        })
      }
    })

    test.describe('notFound() above the matching not-found boundary', () => {
      if (!isNextDev) {
        test('should emit static artifacts', async () => {
          await buildPath('/not-found-above-boundary/child')
          await expectStaticRouteArtifacts('not-found-above-boundary/child')
        })
      }
    })
  })
}

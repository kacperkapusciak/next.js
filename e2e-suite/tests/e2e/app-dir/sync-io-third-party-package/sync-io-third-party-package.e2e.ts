// Ported from test/e2e/app-dir/sync-io-third-party-package/sync-io-third-party-package.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, fileRef, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

// When a dependency reads the clock or randomness during prerendering, its
// frames are ignore-listed, so the error must name the package instead.
const thirdPartyCases = [
  // Bundled server dependency.
  { pathname: '/server-time', packageName: 'external-time', isBundled: true },
  // Server dependency in `serverExternalPackages`.
  {
    pathname: '/server-random',
    packageName: 'external-random',
    isBundled: false,
  },
  // The callback calls a different package from the one that invoked it.
  {
    pathname: '/callback-random',
    packageName: 'external-random',
    isBundled: false,
  },
  // The library invokes the app callback in a queued microtask.
  {
    pathname: '/async-callback-random',
    packageName: 'external-random',
    isBundled: false,
  },
  // The library schedules and performs the read, so no app frame is required.
  {
    pathname: '/package-microtask-time',
    packageName: 'external-time',
    isBundled: true,
  },
  // The app callback calls the package that reads the clock.
  {
    pathname: '/queued-package-time',
    packageName: 'external-time',
    isBundled: true,
  },
  // Dependency rendered from a Client Component.
  { pathname: '/client-time', packageName: 'external-time', isBundled: true },
]

const appCodePaths = ['/user-time', '/callback-time', '/queued-app-time']

function getRedboxExplanation(browser: Browser) {
  return browser.evaluate(() => {
    const portal = Array.from(document.querySelectorAll('nextjs-portal')).find((p) =>
      p.shadowRoot?.querySelector('[data-nextjs-dialog-header]')
    )
    const explanation = portal?.shadowRoot?.querySelector('[data-nextjs-instant-explanation]')
    return {
      text: explanation?.textContent ?? null,
      docsUrl: explanation?.querySelector('a')?.getAttribute('href') ?? null,
    }
  })
}

function messageSentence(packageName: string) {
  return `The call comes from the \`${packageName}\` package.`
}

function explanationFor(pathname: string) {
  return pathname === '/client-time'
    ? 'This value would be evaluated during the prerender, instead of recomputed on each visit.'
    : 'This value can change between renders, so it must be either prerendered or computed later.'
}

function docsUrlFor(pathname: string) {
  const slug = pathname.endsWith('-random')
    ? 'blocking-prerender-crypto'
    : pathname === '/client-time'
      ? 'blocking-prerender-current-time-client'
      : 'blocking-prerender-current-time'
  return `https://nextjs.org/docs/messages/${slug}`
}

test.describe('sync-io-third-party-package', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/sync-io-third-party-package/sync-io-third-party-package.test.ts',
    setup: {
      // A failed deployment can stop at the first prerender error. Include only
      // the externalized package route so its build diagnostic is deterministic.
      ...(isNextDeploy && {
        files: {
          'app/layout.tsx': fileRef('app/layout.tsx'),
          'app/server-random/page.tsx': fileRef('app/server-random/page.tsx'),
          'next.config.ts': fileRef('next.config.ts'),
          'external-random': fileRef('external-random'),
        },
      }),
      skipStart: !isNextDev,
      dependencies: {
        // `file:` installs a copy into node_modules like a published package.
        ...(!isNextDeploy && { 'external-time': 'file:./external-time' }),
        'external-random': 'file:./external-random',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDeploy) {
    test(
      'names the externalized package in the deployment build log',
      { timeout: 240_000 },
      async () => {
        const failed = await next.call('start').then(
          () => false,
          () => true
        )
        expect(failed).toBe(true)

        const output = stripAnsi(await next.get<string>('cliOutput'))
        expect(output).toContain('Route "/server-random": Next.js encountered the unstable value')
        expect(output).toContain(messageSentence('external-random'))
        expect(output).toContain(
          docsUrlFor('/server-random') + '#when-the-read-comes-from-an-external-library'
        )
      }
    )
  } else if (isNextDev) {
    test.each(thirdPartyCases)(
      'names the package in the redbox for $pathname',
      async ({ pathname, packageName }, { browser }) => {
        await openPage(browser, next, pathname)
        await overlay(browser).openRedbox()

        await expect
          .poll(() => getRedboxExplanation(browser), { timeout: 3_000 })
          .toEqual({
            text: `${explanationFor(pathname)} The call comes from the ${packageName} package. Learn more`,
            docsUrl: docsUrlFor(pathname) + '#when-the-read-comes-from-an-external-library',
          })
      }
    )

    test.each(appCodePaths)(
      'does not name a package when app code reads the value on %s',
      async (pathname, { browser }) => {
        await openPage(browser, next, pathname)
        await overlay(browser).openRedbox()

        await expect(async () => {
          expect(await overlay(browser).getRedboxDescription()).toContain(
            'Next.js encountered the unstable value'
          )
          expect(await getRedboxExplanation(browser)).toEqual({
            text: `${explanationFor(pathname)} Learn more`,
            docsUrl: docsUrlFor(pathname),
          })
        }).toPass({ timeout: 3_000 })
      }
    )
  } else {
    for (const { name, isDebugPrerender } of [
      { name: 'without --debug-prerender', isDebugPrerender: false },
      { name: 'with --debug-prerender', isDebugPrerender: true },
    ]) {
      test.describe(`build ${name}`, () => {
        test.beforeAll(async () => {
          const args = ['--experimental-build-mode', 'compile']
          if (isDebugPrerender) {
            args.push('--debug-prerender')
          }
          await next.call('build', { args })
        })

        const prerender = async (pathname: string) => {
          const cliOutputLength = (await next.get<string>('cliOutput')).length
          const args = [
            '--experimental-build-mode',
            'generate',
            '--debug-build-paths',
            `app${pathname}/page.tsx`,
          ]
          if (isDebugPrerender) {
            args.push('--debug-prerender')
          }
          // The build is expected to fail.
          await next.call('build', { args }).catch(() => {})
          return stripAnsi((await next.get<string>('cliOutput')).slice(cliOutputLength))
        }

        test.each(thirdPartyCases)(
          'names the package for $pathname',
          async ({ pathname, packageName, isBundled }) => {
            const output = await prerender(pathname)

            expect(output).toContain(`Route "${pathname}": Next.js encountered the unstable value`)
            if (isBundled && !isTurbopack && !isDebugPrerender) {
              // Webpack only emits server source maps with `--debug-prerender`
              // (or `experimental.serverSourceMaps`). Without them, bundled
              // dependency code can't be told apart from app code, so the
              // message stays unchanged.
              expect(output).not.toContain('The call comes from')
            } else {
              expect(output).toContain(
                `${explanationFor(pathname)} ${messageSentence(packageName)}`
              )
              expect(output).toContain(
                docsUrlFor(pathname) + '#when-the-read-comes-from-an-external-library'
              )
            }
          }
        )

        test.each(appCodePaths)(
          'does not name a package when app code reads the value on %s',
          async (pathname) => {
            const output = await prerender(pathname)

            expect(output).toContain(`Route "${pathname}": Next.js encountered the unstable value`)
            expect(output).toContain(`Learn more: ${docsUrlFor(pathname)}`)
            expect(output).not.toContain('The call comes from')
            expect(output).not.toContain('#when-the-read-comes-from-an-external-library')
          }
        )
      })
    }
  }
})

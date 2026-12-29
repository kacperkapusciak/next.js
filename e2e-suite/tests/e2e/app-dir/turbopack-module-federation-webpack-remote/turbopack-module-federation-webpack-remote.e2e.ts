// Ported from test/e2e/app-dir/turbopack-module-federation-webpack-remote/turbopack-module-federation-webpack-remote.test.ts
import type { Server } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { forceGate, forceGateLazy } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'
import { element } from '../element.util.ts'

const { findPort, startStaticServer } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const webpack = createRequire(import.meta.url)(
  '../../../../../packages/next/dist/compiled/webpack/webpack'
).webpack as typeof import('webpack')

const source =
  'test/e2e/app-dir/turbopack-module-federation-webpack-remote/turbopack-module-federation-webpack-remote.test.ts'

interface BuildResult {
  exitCode: number | string | null
  cliOutput: string
}

const text = async (browser: Browser, selector: string) =>
  (await element(browser, selector)).textContent()

async function buildRemote(
  context: string,
  outputPath: string,
  remoteOrigin: string,
  worker = false
) {
  await new Promise<void>((resolve, reject) => {
    webpack(
      {
        mode: 'development',
        context,
        target: worker ? 'webworker' : 'web',
        entry: {},
        output: {
          path: outputPath,
          publicPath: `${remoteOrigin}/${worker ? 'worker' : 'browser'}/`,
          uniqueName: worker ? 'webpack-worker-catalog' : 'webpack-catalog',
          chunkLoading: worker ? 'import-scripts' : 'jsonp',
          globalObject: 'globalThis',
        },
        plugins: [
          ...(worker
            ? []
            : [
                new webpack.BannerPlugin({
                  raw: true,
                  footer: true,
                  include: /^remoteEntry$/,
                  banner: `;(() => {
                    const container = globalThis.catalog;
                    globalThis.catalog = {
                      ...container,
                      async get(request, ...args) {
                        const factory = await container.get(request, ...args);
                        if (request !== './live') return factory;
                        return (...factoryArgs) => {
                          globalThis.__mfFixtureLiveFactoryCalls =
                            (globalThis.__mfFixtureLiveFactoryCalls ?? 0) + 1;
                          return factory(...factoryArgs);
                        };
                      },
                    };
                  })();`,
                }),
              ]),
          new webpack.container.ModuleFederationPlugin({
            name: worker ? 'workerCatalog' : 'catalog',
            filename: worker ? 'remoteEntry.mjs' : 'remoteEntry',
            exposes: {
              './component': './component.js',
              './message': './message.js',
              './alias-message': './alias-message.js',
              './callable': './callable.cjs',
              './object': './object.cjs',
              './live': './live.js',
              './shared-commonjs': './shared-commonjs.cjs',
            },
            shared: {
              'alias-share': {
                import: false,
                strictVersion: true,
                requiredVersion: '^2.0.0',
              },
              'relative-share': { import: false, requiredVersion: '1.0.0' },
              ...Object.fromEntries(
                [
                  'federation-shared-class',
                  'federation-shared-marked',
                  'federation-shared-esm',
                ].map(
                  (name) =>
                    [
                      name,
                      {
                        import: false,
                        strictVersion: true,
                        requiredVersion: '1.0.0',
                      },
                    ] as const
                )
              ),
              'shared-value': {
                strictVersion: true,
                requiredVersion: '^1.0.0',
              },
            },
          }),
        ],
      },
      (error, stats) => {
        if (error) return reject(error)
        if (stats?.hasErrors()) {
          return reject(new Error(stats.toString({ errors: true })))
        }
        resolve()
      }
    )
  })
}

test.describe(
  'turbopack module federation with a webpack remote',
  { skip: forceGate('turbopack && !deploy') },
  () => {
    // The separately launched webpack server is not reachable from a deployed fixture.
    const next = createNextApp({ source, setup: { skipStart: true } })

    let remoteServer: Server | undefined

    test.beforeAll(async () => {
      const remotePort = await findPort()
      const remoteOrigin = `http://localhost:${remotePort}`
      // The app inherits these from its host process, which starts here.
      process.env.MF_REMOTE_ORIGIN = remoteOrigin
      process.env.NEXT_PUBLIC_MF_REMOTE_ORIGIN = remoteOrigin
      await next.start()
      const remoteOutput = join(next.testDir, 'remote-dist')
      const remoteContext = join(next.testDir, 'remote')
      await buildRemote(remoteContext, join(remoteOutput, 'browser'), remoteOrigin)
      await buildRemote(remoteContext, join(remoteOutput, 'worker'), remoteOrigin, true)
      remoteServer = await startStaticServer(remoteOutput, undefined, remotePort)
      await writeSharedProvider(next)
      await next.call('start')
    })

    test.afterAll(async () => {
      delete process.env.MF_REMOTE_ORIGIN
      delete process.env.NEXT_PUBLIC_MF_REMOTE_ORIGIN
      const server = remoteServer
      if (server) {
        await new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()))
          // Browser connections can remain open until the Next.js fixture is destroyed.
          server.closeAllConnections()
        })
      }
      await next.stop()
    })

    // Under React 18 the App Router page never renders the remote modules, so
    // these assertions time out.
    test(
      'loads a module exposed by webpack',
      { skip: forceGate('!react18') },
      async ({ browser }) => {
        await openPage(browser, next, '/')
        await expect(async () => {
          expect(await text(browser, '#remote-message')).toBe('hello from Turbopack host sharing')
          expect(await text(browser, '#remote-react-component')).toBe(
            'next/dynamic from webpack remote'
          )
          expect(await text(browser, '#federated-wrapper')).toBe(
            'hello from Turbopack host sharing'
          )
          expect(await text(browser, '#aliased-provider')).toBe(
            '2.x provider chosen by the client resolver | Turbopack host sharing'
          )
          expect(await text(browser, '#worker-message')).toBe('hello from Turbopack host sharing')
          expect(await text(browser, '#remote-exports')).toBe(
            'callable default | object default | live default:before:after | true'
          )
          expect(await browser.evaluate('globalThis.__mfFixtureLiveFactoryCalls')).toBe(1)
          expect(await text(browser, '#remote-script-count')).toBe('1')
        }).toPass({ timeout: 3_000 })
      }
    )

    test(
      'preserves the CommonJS value for a webpack share consumer',
      { skip: forceGate('!react18') },
      async ({ browser }) => {
        await openPage(browser, next, '/')
        await expect(async () => {
          const result = await text(browser, '#shared-commonjs')
          expect(result).not.toBe('loading')
        }).toPass({ timeout: 3_000 })
        await expect(await element(browser, '#shared-commonjs')).toHaveText(
          'class from Turbopack host sharing | marked CommonJS | live ESM:before:after'
        )
      }
    )

    test('loads direct, wrapped and effect imports from a Pages route', async ({ browser }) => {
      await openPage(browser, next, '/pages-federation-browser')
      await expect(async () => {
        expect(await text(browser, '#remote-react-component')).toBe(
          'next/dynamic from webpack remote'
        )
        for (const selector of ['#federated-wrapper', '#pages-federated-effect']) {
          expect(await text(browser, selector)).toBe('hello from Turbopack host sharing')
        }
      }).toPass({ timeout: 3_000 })
    })

    test(
      'falls back when an existing script loaded without its container',
      { timeout: 45_000 },
      async ({ browser }) => {
        await openPage(browser, next, '/preloaded-remotes')
        await expect(async () => {
          expect(await text(browser, '#fallback')).toBe('hello from Turbopack host sharing')
          expect(await text(browser, '#missing')).toContain(
            'Timed out waiting for external script /no-container.js'
          )
        }).toPass({ timeout: 40_000 })
        expect(
          await browser.evaluate(
            `document.head.querySelectorAll('script[src="/no-container.js"]').length`
          )
        ).toBe(1)
      }
    )

    test.each(['within the deadline', 'after fallback'])(
      'handles a page-owned script that completes %s',
      async (completion, { browser }) => {
        const entry = await next.call<string>('readFile', 'remote-dist/browser/remoteEntry')
        let release!: () => void
        let requestPaused = false
        const responsePaused = new Promise<void>((resolve) => (release = resolve))
        try {
          await browser.clock.install()
          await browser.addInitScript(() => {
            const listen = HTMLScriptElement.prototype.addEventListener
            HTMLScriptElement.prototype.addEventListener = function (
              this: HTMLScriptElement,
              ...args: Parameters<HTMLScriptElement['addEventListener']>
            ) {
              if (args[0] === 'load' && this.dataset.pageOwned === 'true') {
                this.dataset.observed = 'true'
              }
              listen.apply(this, args)
            }
          })
          await browser.route('**/stalled-catalog', async (route) => {
            requestPaused = true
            await responsePaused
            await route.fulfill({
              contentType: 'application/javascript',
              body: `${entry}\nglobalThis.stalledCatalog = catalog; document.currentScript.dataset.executed = 'true';`,
            })
          })
          await openPage(browser, next, '/preloaded-remotes?stalled&page-owned', {
            waitUntil: 'domcontentloaded',
            // The held script can block load, which the hydration helper waits for.
            waitHydration: false,
          })
          const script = browser.locator('head script[data-page-owned][data-observed]')
          await script.waitFor({ state: 'attached' })
          await expect.poll(() => requestPaused, { timeout: 3_000 }).toBe(true)
          await browser.clock.fastForward(6_000)
          // Use locators while the response is held; the browser helper waits for load.
          const fallback = browser.locator('#fallback')
          expect(await fallback.textContent()).toBe('loading')
          const expectLoaded = () =>
            expect(async () => {
              expect(await fallback.textContent()).toBe('hello from Turbopack host sharing')
            }).toPass({ timeout: 3_000 })
          const fallbackScript = browser.locator('head script[src$="/browser/remoteEntry"]')
          if (completion === 'after fallback') {
            await browser.clock.fastForward(25_000)
            await expectLoaded()
            expect(await fallbackScript.count()).toBe(1)
          }
          const executed = browser.locator('head script[data-page-owned][data-executed]')
          expect(await executed.count()).toBe(0)
          release()
          await executed.waitFor({ state: 'attached' })
          await expectLoaded()
          expect(await fallbackScript.count()).toBe(completion === 'after fallback' ? 1 : 0)
          expect(await browser.locator('head script[src="/stalled-catalog"]').count()).toBe(1)
          expect(await script.count()).toBe(1)
        } finally {
          release()
        }
      }
    )

    test('tries the next candidate after a newly inserted script stalls', async ({ browser }) => {
      let release!: () => void
      let requestPaused = false
      const responsePaused = new Promise<void>((resolve) => (release = resolve))
      try {
        await browser.clock.install()
        await browser.route('**/stalled-catalog', async (route) => {
          requestPaused = true
          await responsePaused
          await route.fulfill({
            contentType: 'application/javascript',
            body: '// No container installed by this late response.',
          })
        })
        await openPage(browser, next, '/preloaded-remotes?stalled', {
          waitUntil: 'domcontentloaded',
          // Like the page-owned cases, do not wait for load with the response held.
          waitHydration: false,
        })
        const pending = browser.locator('head script[src="/stalled-catalog"]')
        await pending.waitFor({ state: 'attached' })
        await expect.poll(() => requestPaused, { timeout: 3_000 }).toBe(true)
        const fallback = browser.locator('#fallback')
        await browser.clock.fastForward(6_000)
        expect(await pending.count()).toBe(1)
        expect(await fallback.textContent()).toBe('loading')
        await browser.clock.fastForward(25_000)
        await expect(async () => {
          expect(await pending.count()).toBe(0)
          expect(await fallback.textContent()).toBe('hello from Turbopack host sharing')
        }).toPass({ timeout: 3_000 })
      } finally {
        release()
      }
    })
  }
)

async function writeSharedProvider(next: NextApp) {
  // Use a package provider so the remote's strict range exercises inference.
  await next.patchFile(
    'node_modules/shared-value/package.json',
    JSON.stringify({ name: 'shared-value', version: '1.2.0', main: 'index.js' })
  )
  await next.patchFile(
    'node_modules/shared-value/index.js',
    'exports.value = "Turbopack host sharing"'
  )
  await next.patchFile(
    'node_modules/alias-share/package.json',
    JSON.stringify({ name: 'alias-share', version: '1.0.0', main: 'index.js' })
  )
  await next.patchFile(
    'node_modules/alias-share/index.js',
    'exports.value = "wrong provider from node_modules"'
  )
  for (const [name, filename, source] of [
    [
      'federation-shared-class',
      'index.cjs',
      'module.exports = class SharedClass { message = "class from Turbopack host sharing" }',
    ],
    [
      'federation-shared-marked',
      'index.cjs',
      `Object.defineProperty(exports, '__esModule', { value: true })
       exports.default = 'marked CommonJS'
       exports.self = () => module.exports`,
    ],
    [
      'federation-shared-esm',
      'index.mjs',
      `export let value = await Promise.resolve('before')
       export function update() { value = 'after' }
       export function reset() { value = 'before' }
       export default 'live ESM'`,
    ],
  ]) {
    await next.patchFile(
      `node_modules/${name}/package.json`,
      JSON.stringify({ name, version: '1.0.0', main: filename })
    )
    await next.patchFile(`node_modules/${name}/${filename}`, source)
  }
  // The selected export lives below a type-only manifest. Webpack's strict
  // consumer must get the version from the package root, not the ESM marker.
  const aliasProvider = 'node_modules/aliased-shared-provider'
  await next.patchFile(
    `${aliasProvider}/package.json`,
    JSON.stringify({
      name: 'aliased-shared-provider',
      version: '2.1.0',
      exports: './dist/esm/index.js',
    })
  )
  await next.patchFile(`${aliasProvider}/dist/esm/package.json`, JSON.stringify({ type: 'module' }))
  await next.patchFile(
    `${aliasProvider}/dist/esm/index.js`,
    'export const value = "2.x provider chosen by the client resolver"'
  )
}

test.describe(
  'server-side webpack federation imports',
  { skip: forceGate('turbopack && !deploy') },
  () => {
    // These cases change the fixture on disk and assert local build diagnostics.
    const next = createNextApp({
      source,
      setup: {
        skipStart: true,
        env: {
          MF_REMOTE_ORIGIN: 'http://localhost:1',
          NEXT_PUBLIC_MF_REMOTE_ORIGIN: 'http://localhost:1',
        },
      },
    })

    test.beforeAll(async () => {
      await next.start()
      await writeSharedProvider(next)
    })
    test.afterAll(() => next.stop())

    async function expectRejectedRemote(runtime: 'nodejs' | 'edge') {
      const diagnostic = 'Module Federation remotes are only supported in browser client code'
      const pathname = `/server-federation-${runtime}`
      await next.patchFile(
        `app${pathname}/route.js`,
        `import { message } from 'catalog/message'
       ${runtime === 'edge' ? "export const runtime = 'edge'" : ''}
       export function GET() { return new Response(message) }`,
        async () => {
          if (isNextDev) {
            await next.call('start')
            try {
              const response = await fetch(next.url + pathname)
              expect(response.status).toBe(500)
              await expect
                .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
                .toContain(diagnostic)
            } finally {
              await next.call('stop')
            }
          } else {
            const build = await next.call<BuildResult>('build')
            expect(build.exitCode).not.toBe(0)
            expect(build.cliOutput).toContain(diagnostic)
          }
        }
      )
    }

    test('rejects a remote in a Node.js route', async () => {
      await expectRejectedRemote('nodejs')
    })

    test.each([
      ['app', 'direct'],
      ['app', 're-export'],
      ['pages', 'direct'],
      ['pages', 're-export'],
      ['pages', 'SSR-enabled dynamic wrapper'],
    ])('rejects a static remote %s SSR import (%s)', async (router, kind, { browser }) => {
      const pathname = `/static-federation-${router}`
      const appRouter = router === 'app'
      const reexport = kind === 're-export'
      const dynamicWrapper = kind === 'SSR-enabled dynamic wrapper'
      const page = appRouter ? `app${pathname}/page.js` : `pages${pathname}.js`
      const request = reexport
        ? appRouter
          ? '../../federation-reexport'
          : '../federation-reexport'
        : 'catalog/message'
      const diagnostic = 'A static Module Federation import cannot be compiled for server rendering'
      const verify = async () => {
        await next.patchFile(
          page,
          dynamicWrapper
            ? `import dynamic from 'next/dynamic'
             const Wrapper = dynamic(() => import('../app/federated-wrapper'))
             export default function Page() { return <Wrapper /> }`
            : `${appRouter ? "'use client';" : ''}
             import { message } from '${request}'
             export default function Page() { return <p>{message}</p> }`,
          async () => {
            if (isNextDev) {
              await next.call('start')
              try {
                expect((await fetch(next.url + pathname)).status).toBe(500)
                if (!appRouter) {
                  // In Pages dev, the browser subscription reports the issue.
                  await openPage(browser, next, pathname)
                }
                await expect
                  .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
                  .toContain(diagnostic)
              } finally {
                await next.call('stop')
              }
            } else {
              const build = await next.call<BuildResult>('build')
              expect(build.exitCode).not.toBe(0)
              const expectedImporter = dynamicWrapper
                ? 'app/federated-wrapper.tsx'
                : reexport
                  ? 'federation-reexport.js'
                  : page
              const output = stripAnsi(build.cliOutput).replaceAll('\r\n', '\n')
              expect(output).toContain(`./${expectedImporter}\nError: ${diagnostic}`)
              expect(output).not.toContain(
                `./.turbopack-module-federation-browser-only.js\nError: ${diagnostic}`
              )
              expect(build.cliOutput).not.toContain(
                'Module Federation remotes are only supported in browser client code'
              )
            }
          }
        )
      }
      if (reexport) {
        await next.patchFile(
          'federation-reexport.js',
          `export { message } from 'catalog/message'`,
          verify
        )
      } else {
        await verify()
      }
    })

    test('reports the malformed manifest of a shared provider', async ({ browser }) => {
      const manifest = 'node_modules/aliased-shared-provider/dist/esm/package.json'
      const expectInvalidManifest = (output: string) => {
        const normalized = stripAnsi(output).replaceAll('\\', '/')
        expect(normalized).toContain(
          `Invalid federation provider manifest ${manifest}: key must be a string`
        )
      }

      await next.patchFile(manifest, '{invalid', async () => {
        if (isNextDev) {
          await next.call('start')
          try {
            await openPage(browser, next, '/')
            await expect(async () =>
              expectInvalidManifest(await next.get<string>('cliOutput'))
            ).toPass({ timeout: 3_000 })
          } finally {
            await next.call('stop')
          }
        } else {
          const build = await next.call<BuildResult>('build')
          expect(build.exitCode).not.toBe(0)
          expectInvalidManifest(build.cliOutput)
        }
      })
    })

    test.each([
      [
        'invalid shared range shorthand',
        "shared: { react: '^not-a-range' }",
        "Module Federation shared entry 'react' has an invalid version range",
      ],
      [
        'shared providers without remotes',
        "name: 'host', shared: ['react']",
        'Module Federation shared requires at least one remote',
      ],
    ])('reports a user diagnostic for %s', async (_, federation, diagnostic, { browser }) => {
      await next.patchFile(
        'next.config.js',
        `module.exports = { experimental: { turbopackModuleFederation: {
        ${federation}
      } } }`,
        async () => {
          if (isNextDev) {
            await next.call('start')
            try {
              await openPage(browser, next, '/')
              await expect
                .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
                .toContain(diagnostic)
            } finally {
              await next.call('stop')
            }
          } else {
            const build = await next.call<BuildResult>('build')
            expect(build.exitCode).not.toBe(0)
            expect(build.cliOutput).toContain(diagnostic)
            expect(build.cliOutput).not.toContain('An unexpected Turbopack error occurred')
          }
        }
      )
    })

    // Edge Runtime is not supported with Cache Components.
    test('rejects a remote in an Edge route', async () => {
      await forceGateLazy(next, '!cacheComponents')
      await expectRejectedRemote('edge')
    })
  }
)

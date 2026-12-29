// Ported from test/development/app-dir/lazy-dynamic-imports/lazy-dynamic-imports-server.test.ts
// Sandbox: fresh
import { AsyncResource } from 'node:async_hooks'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe(
  'lazy-dynamic-imports',
  { skip: !isTurbopack && 'the source runs only with Turbopack' },
  () => {
    const next = createNextApp({
      source: 'test/development/app-dir/lazy-dynamic-imports/lazy-dynamic-imports-server.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // `patchFile` calls back outside the test's async context, where e2e cancels
    // locator steps and retries.
    const patchFile = (...[filename, content, run]: Parameters<typeof next.patchFile>) =>
      next.patchFile(filename, content, run && AsyncResource.bind(run))
    const render = async (pathname: string) => (await fetch(next.url + pathname)).text()
    const fetchJson = async (pathname: string) => (await fetch(next.url + pathname)).json()

    // From `lazy-dynamic-imports.util.ts`, which sets up the old app as well.
    async function assetsContaining(
      marker: string,
      outputDir: 'static' | 'server' = 'static'
    ): Promise<string[]> {
      const root = path.join(next.testDir, next.distDir, outputDir)
      const matches: string[] = []

      async function walk(dir: string) {
        for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
          const entryPath = path.join(dir, entry.name)
          if (entry.isDirectory()) {
            await walk(entryPath)
          } else if (
            // The dev server may rewrite a chunk while we are walking it.
            (await fs.readFile(entryPath, 'utf8').catch(() => '')).includes(marker)
          ) {
            matches.push(entryPath)
          }
        }
      }

      await walk(root)
      return matches
    }

    test('loads instrumentation dynamic imports during startup', async () => {
      expect(
        await fetch(next.url + '/api/lazy-import').then((res) => res.status)
      ).toBe(200)
      await expect(async () => {
        expect(await next.get('cliOutput')).toContain(
          'instrumentation-startup-target-marker'
        )
      }).toPass({ timeout: 3_000 })
    })

    for (const { name, entryPath, targetPath, route, marker } of [
      {
        name: 'route handler',
        entryPath: 'app/api/lazy-import/route.ts',
        targetPath: 'app/api/lazy-import/target.ts',
        route: '/api/lazy-import',
        marker: 'route-lazy-target-marker',
      },
      {
        name: 'Pages API',
        entryPath: 'pages/api/lazy-import-pages.ts',
        targetPath: 'lib/lazy-pages-api-target.ts',
        route: '/api/lazy-import-pages',
        marker: 'pages-api-lazy-target-marker',
      },
    ]) {
      test(`compiles ${name} imports when reached`, async () => {
        await patchFile(
          targetPath,
          (content) => `${content}\nexport const invalid = ;`,
          async () => {
            expect(await fetchJson(route)).toEqual({
              value: 'idle',
            })
            expect(await assetsContaining(marker, 'server')).toHaveLength(0)
          }
        )

        // Rebuild the owning entry after restoration without activating the import.
        await patchFile(
          entryPath,
          (content) => content!.replace("'idle'", "'ready'"),
          async () => {
            await expect(async () => {
              expect(await fetchJson(route)).toEqual(
                {
                  value: 'ready',
                }
              )
            }).toPass({ timeout: 3_000 })
            expect(await assetsContaining(marker, 'server')).toHaveLength(0)

            const responses = await Promise.all([
              fetchJson(`${route}?load=1`),
              fetchJson(`${route}?load=1`),
            ])
            expect(responses).toEqual([{ value: marker }, { value: marker }])
          }
        )

        await patchFile(
          targetPath,
          (content) => content!.replace(marker, `updated-${marker}`),
          async () => {
            await expect(async () => {
              expect(
                await fetchJson(`${route}?load=1`)
              ).toEqual({ value: `updated-${marker}` })
            }).toPass({ timeout: 10_000 })
          }
        )
      })
    }

    test('compiles Pages SSR imports when reached', async () => {
      const targetPath = path.join('lib', 'lazy-pages-ssr-target.ts')
      await patchFile(
        targetPath,
        (content) => `${content}\nexport const invalid = ;`,
        async () => {
          expect(await render('/lazy-ssr')).toContain('idle')
          expect(
            await assetsContaining('pages-ssr-lazy-target-marker', 'server')
          ).toHaveLength(0)
        }
      )

      await patchFile(
        'pages/lazy-ssr.tsx',
        (content) => content!.replace("'idle'", "'ready'"),
        async () => {
          await expect(async () => {
            const $ = cheerio.load(await render('/lazy-ssr'))
            expect($('#pages-ssr-lazy-value').text()).toBe('ready')
          }).toPass({ timeout: 3_000 })
          expect(
            await assetsContaining('pages-ssr-lazy-target-marker', 'server')
          ).toHaveLength(0)

          const renders = await Promise.all([
            render('/lazy-ssr?load=1'),
            render('/lazy-ssr?load=1'),
          ])
          for (const html of renders) {
            expect(html).toContain('pages-ssr-lazy-target-marker')
          }
        }
      )

      await patchFile(
        targetPath,
        (content) =>
          content!.replace(
            'pages-ssr-lazy-target-marker',
            'updated-pages-ssr-lazy-target-marker'
          ),
        async () => {
          await expect(async () => {
            expect(await render('/lazy-ssr?load=1')).toContain(
              'updated-pages-ssr-lazy-target-marker'
            )
          }).toPass({ timeout: 10_000 })
        }
      )
    })

    test('keeps proxy imports eager', async () => {
      expect(
        await fetchJson('/lazy-proxy-probe')
      ).toEqual({ value: 'idle' })
      expect(
        await assetsContaining('proxy-lazy-target-marker', 'server')
      ).not.toHaveLength(0)
      expect(
        await fetchJson('/lazy-proxy-probe?load=1')
      ).toEqual({ value: 'proxy-lazy-target-marker' })
    })

    test('does not reload a page whose render activates a dynamic import, and refreshes it after editing the target', async ({ browser }) => {
      const valuePath = path.join('app', 'server-import-reload', 'value.ts')
      // Documents and RSC requests for the page. A reload, or a refresh for the activation that
      // the page's own render caused, would request it again.
      const pageRequests: string[] = []
      let documentRequests = 0
      await openPage(browser, next, '/server-import-reload', {
        recordLogs: true,
        beforePageLoad(page) {
          page.on('request', (request) => {
            if (new URL(request.url()).pathname === '/server-import-reload') {
              pageRequests.push(request.url())
              if (request.resourceType() === 'document') {
                documentRequests++
              }
            }
          })
        },
      })
      await expect(browser.locator('#server-import-reload')).toHaveText('server-import-reload-marker')
      await expect(async () => {
        expect(
          (await browserLogs(browser)).some(({ message }) =>
            message.includes('[HMR] connected')
          )
        ).toBe(true)
      }).toPass({ timeout: 3_000 })
      // A reload or refresh follows the HMR subscription and the end of the activation's update.
      await waitFor(1000)
      expect(pageRequests).toHaveLength(1)

      await patchFile(
        valuePath,
        (content) => content!.replace('reload-marker', 'reload-updated'),
        async () => {
          await expect(browser.locator('#server-import-reload')).toHaveText('server-import-reload-updated', {
        timeout: 3_000,
      })
          // Only the edit's refetch, so a refresh for the activation that came after the wait
          // above is caught too.
          expect(pageRequests).toHaveLength(2)
        }
      )
      expect(documentRequests).toBe(1)
    })

    test('reports a compile error in an activated dynamic import without refreshing the page', async ({ browser }) => {
      const valuePath = path.join('app', 'server-import-error', 'value.ts')
      const pageRequests: string[] = []
      let documentRequests = 0
      await openPage(browser, next, '/server-import-error', {
        recordLogs: true,
        beforePageLoad(page) {
          page.on('request', (request) => {
            if (new URL(request.url()).pathname === '/server-import-error') {
              pageRequests.push(request.url())
              if (request.resourceType() === 'document') {
                documentRequests++
              }
            }
          })
        },
      })
      await expect(browser.locator('#server-import-error')).toHaveText('server-import-error-marker')
      await expect(async () => {
        expect(
          (await browserLogs(browser)).some(({ message }) =>
            message.includes('[HMR] connected')
          )
        ).toBe(true)
      }).toPass({ timeout: 3_000 })
      await waitFor(1000)
      expect(pageRequests).toHaveLength(1)

      const originalValue = await next.call<string>('readFile', valuePath)
      try {
        await patchFile(
          valuePath,
          `export { value } from './missing-module'\n`
        )
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxSource()).toContain(
          './app/server-import-error/value.ts'
        )
        // A refresh would refetch the page into the broken module.
        await waitFor(1000)
        expect(pageRequests).toHaveLength(1)

        await patchFile(
          valuePath,
          `export const value = 'server-import-error-fixed'\n`
        )
        await expect(browser.locator('#server-import-error')).toHaveText('server-import-error-fixed', {
        timeout: 3_000,
      })
        // Only the fix's refetch, so a refresh into the broken module that came after the wait
        // above is caught too.
        expect(pageRequests).toHaveLength(2)
        expect(documentRequests).toBe(1)
      } finally {
        await patchFile(valuePath, originalValue)
      }
    })

    test('updates a Pages page after editing a target that only getServerSideProps imports', async ({ browser }) => {
      const targetPath = path.join('lib', 'lazy-gssp-reload-target.ts')
      let loads = 0
      await openPage(browser, next, '/lazy-gssp-reload', {
        beforePageLoad(page) {
          page.on('load', () => {
            loads++
          })
        },
      })
      await expect(browser.locator('#lazy-gssp-reload')).toHaveText('lazy-gssp-reload-marker')

      await patchFile(
        targetPath,
        (content) => content!.replace('reload-marker', 'reload-updated'),
        async () => {
          await expect(browser.locator('#lazy-gssp-reload')).toHaveText('lazy-gssp-reload-updated', {
        timeout: 3_000,
      })
        }
      )
      expect(loads).toBe(1)
    })

    test('refreshes a page after editing the target of a nested lazy import', async ({ browser }) => {
      await openPage(browser, next, '/nested-server-edit')
      await expect(browser.locator('#nested-server-edit')).toHaveText('nested-inner-marker')
      await patchFile(
        path.join('app', 'nested-server-edit', 'inner.ts'),
        (content) => content!.replace('inner-marker', 'inner-updated'),
        async () => {
          await expect(browser.locator('#nested-server-edit')).toHaveText('nested-inner-updated', {
        timeout: 3_000,
      })
        }
      )
    })

    test('does not compile a server component dynamic import before it is reached', async () => {
      const targetPath = path.join(
        'app',
        'server-graph',
        'lazy-server-content.tsx'
      )
      const originalTarget = await next.call<string>('readFile', targetPath)

      try {
        await patchFile(
          targetPath,
          `${originalTarget}\nexport const invalid = ;`
        )
        expect(await render('/server-graph')).toContain(
          'reveal server graph'
        )
        expect(
          await assetsContaining('server-graph-marker', 'server')
        ).toHaveLength(0)
      } finally {
        await patchFile(targetPath, originalTarget)
      }
      const renders = await Promise.all([
        render('/server-graph?show=1'),
        render('/server-graph?show=1'),
      ])
      for (const html of renders) {
        expect(html).toContain('server-graph-marker')
        expect(html).toContain('hydrate-client')
        expect(html).not.toContain('Could not find the module')
      }
    })

    test('preserves client and server references behind a lazy server component import', async ({ browser }) => {
      await openPage(browser, next, '/server-graph')

      expect(await browser.evaluate(`!!document.querySelector('#server-graph-marker')`)).toBe(false)
      await browser.locator('#reveal-server-graph').click()
      await browser.locator('#server-graph-marker').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#server-graph-marker')).toHaveText('server-graph-marker', {
        timeout: 3_000,
      })

      await browser.locator('#hydrate-client').click()
      await browser.locator('#hydration-result').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#hydration-result')).toHaveText('hydrated', {
        timeout: 3_000,
      })

      await browser.locator('#run-hidden-action').click()
      await browser.locator('#hidden-action-result').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#hidden-action-result')).toHaveText('hidden-action-result', {
        timeout: 3_000,
      })

      const targetPath = path.join(
        'app',
        'server-graph',
        'lazy-server-content.tsx'
      )
      const originalTarget = await next.call<string>('readFile', targetPath)
      try {
        await patchFile(
          targetPath,
          originalTarget.replace(
            'server-graph-marker',
            'updated-server-graph-marker'
          )
        )
        await expect(async () => {
          expect(await render('/server-graph?show=1')).toContain(
            'updated-server-graph-marker'
          )
        }).toPass({ timeout: 10_000 })
      } finally {
        await patchFile(targetPath, originalTarget)
      }
    })

    test('activates dynamic imports reached during server rendering', async () => {
      const hostPath = path.join('app', 'ssr-dynamic', 'host.tsx')
      const targetPath = path.join('app', 'ssr-dynamic', 'ssr-target.tsx')
      const originalHost = await next.call<string>('readFile', hostPath)
      const originalTarget = await next.call<string>('readFile', targetPath)

      try {
        await patchFile(
          targetPath,
          `${originalTarget}\nexport const invalid = ;`
        )
        expect(await render('/ssr-dynamic')).toContain(
          'SSR target not rendered'
        )
        expect(
          await assetsContaining('ssr-lazy-marker-4f31', 'server')
        ).toHaveLength(0)
      } finally {
        await patchFile(targetPath, originalTarget)
      }

      await expect(async () => {
        expect(await render('/ssr-dynamic?target=ssr')).toContain(
          'ssr-lazy-marker-4f31'
        )
      }).toPass({ timeout: 3_000 })
      expect(
        await assetsContaining('ssr-lazy-marker-4f31', 'server')
      ).not.toHaveLength(0)
      expect(await assetsContaining('ssr-lazy-marker-4f31')).toHaveLength(0)

      try {
        await patchFile(
          hostPath,
          originalHost.replace('<SsrTarget />', '<SsrTarget key="edited" />')
        )
        await expect(async () => {
          expect(await render('/ssr-dynamic?target=ssr')).toContain(
            'ssr-lazy-marker-4f31'
          )
        }).toPass({ timeout: 3_000 })
      } finally {
        await patchFile(hostPath, originalHost)
      }

      const renders = await Promise.all([
        render('/ssr-dynamic?target=concurrent'),
        render('/ssr-dynamic?target=concurrent'),
      ])
      for (const html of renders) {
        expect(html).toContain('concurrent-lazy-marker-6c20')
      }
    })
  }
)

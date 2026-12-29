// Ported from test/development/app-dir/server-hmr/server-hmr-routes.test.ts
import { AsyncResource } from 'node:async_hooks'
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate, forceGateLazy } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectText } from '../element.util.ts'

// Server HMR is a Turbopack-only feature
test.describe('server-hmr', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source: 'test/development/app-dir/server-hmr/server-hmr-routes.test.ts',
    setup: { env: { NEXT_TEST_SERVER_HMR_DIFFING: '1' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('source maps', () => {
    test("stack frames from eval'd HMR modules point to original source locations", async () => {
      await fetch(next.url + '/sourcemaps').catch(() => {})

      await next.patchFile('app/sourcemaps/page.tsx', (content) =>
        content!.replace('hmr-trigger: 0', 'hmr-trigger: 1')
      )

      const outputLengthBeforeFetch = (await next.get<string>('cliOutput')).length
      await fetch(next.url + '/sourcemaps').catch(() => {})

      await expect(async () => {
        expect((await next.get<string>('cliOutput')).slice(outputLengthBeforeFetch)).toContain(
          'hmr-sourcemap-test-error'
        )
      }).toPass({ timeout: 3_000 })

      const outputAfterHmr = (await next.get<string>('cliOutput')).slice(outputLengthBeforeFetch)

      // Without proper sourcemaps, the stack frame doesn't include the accurate file number
      expect(outputAfterHmr).toMatch(/page\.tsx:4:9/)
    })
  })

  test.describe('metadata route hmr', () => {
    test('does not prevent page hmr when metadata route has been loaded', async ({ browser }) => {
      // Load the manifest route first. This causes the manifest runtime to
      // register its __turbopack_server_hmr_apply__ on globalThis, which
      // would overwrite the page's handler if the multi-cast registry is
      // broken.
      await fetch(next.url + '/manifest.webmanifest')

      await openPage(browser, next, '/module-preservation')

      // Patch the page to a known unique string regardless of prior test state
      await next.patchFile('app/module-preservation/page.tsx', (content) =>
        content!.replace(/<p id="greeting">.*?<\/p>/, () => {
          return '<p id="greeting">metadata-hmr-test-initial</p>'
        })
      )

      await expectText(browser, '#greeting', 'metadata-hmr-test-initial')

      await next.patchFile('app/module-preservation/page.tsx', (content) =>
        content!.replace('metadata-hmr-test-initial', 'metadata-hmr-test-updated')
      )

      await expectText(browser, '#greeting', 'metadata-hmr-test-updated')
    })

    test('reflects manifest dep changes on fetch/refresh', async () => {
      const initial = await fetch(next.url + '/manifest.webmanifest').then((res) => res.json())
      expect(initial.name).toBe('Version 0')

      await next.patchFile('app/manifest-dep.ts', (content) =>
        content!.replace('Version 0', 'Version 1')
      )

      await expect(async () => {
        const updated = await fetch(next.url + '/manifest.webmanifest').then((res) => res.json())
        expect(updated.name).toBe('Version 1')
      }).toPass({ timeout: 3_000 })
    })

    test('does not re-evaluate an unmodified dep when manifest changes', async () => {
      const initial = await fetch(next.url + '/manifest.webmanifest').then((res) => res.json())
      const initialDepEvaluatedAt = initial.depEvaluatedAt

      // Patch manifest.ts itself, not the dep module
      await next.patchFile('app/manifest.ts', (content) =>
        content!.replace('_hmrTrigger = 0', '_hmrTrigger = 1')
      )

      await expect(async () => {
        const updated = await fetch(next.url + '/manifest.webmanifest').then((res) => res.json())
        // manifest.ts should have been re-evaluated (new timestamp)
        expect(updated.manifestEvaluatedAt).not.toBe(initial.manifestEvaluatedAt)
        // manifest-dep.ts should NOT have been re-evaluated
        expect(updated.depEvaluatedAt).toBe(initialDepEvaluatedAt)
      }).toPass({ timeout: 3_000 })
    })
  })

  test.describe('route handler hmr', () => {
    function getText(res: Response) {
      return res.ok
        ? res.text()
        : Promise.reject(new Error('Failed to fetch route handler: ' + res.status))
    }

    test('reflects route handler changes on fetch/refresh', async () => {
      const initial = await fetch(next.url + '/api/hello').then(getText)
      expect(initial).toBe('version: 0')

      await next.patchFile('app/api/hello/route.ts', (content) =>
        content!.replace('version: 0', 'version: 1')
      )

      await expect(async () => {
        const updated = await fetch(next.url + '/api/hello').then(getText)
        expect(updated).toBe('version: 1')
      }).toPass({ timeout: 3_000 })
    })

    test('does not re-evaluate an unmodified dependency when route changes', async () => {
      const initial = await fetch(next.url + '/api/with-dep').then((res) => res.json())
      expect(initial.routeVersion).toBe('v1')
      const initialDepEvaluatedAt = initial.depEvaluatedAt

      // Change only the route module, not the dependency
      await next.patchFile('app/api/with-dep/route.ts', (content) =>
        content!.replace("'v1'", "'v2'")
      )

      await expect(async () => {
        const updated = await fetch(next.url + '/api/with-dep').then((res) => res.json())

        // The route change should be reflected in the response
        expect(updated.routeVersion).toBe('v2')

        // The unmodified dependency should NOT have been re-evaluated
        expect(updated.depEvaluatedAt).toBe(initialDepEvaluatedAt)
      }).toPass({ timeout: 3_000 })
    })
  })

  test.describe('new export on an already-evaluated module', () => {
    async function fetchJson(pathname: string) {
      const res = await fetch(next.url + pathname)
      expect(res.status).toBe(200)
      return res.json()
    }

    test('exposes the new export to a newly added route handler', async () => {
      const initial = await fetchJson('/api/new-export/alpha')
      expect(initial.result).toBe('alpha:x')
      const outputLengthBeforePatch = (await next.get<string>('cliOutput')).length

      await next.patchFile(
        'app/api/new-export/shared.ts',
        (content) =>
          content +
          `
export function gamma(input: string) {
  return 'gamma:' + input
}
`,
        AsyncResource.bind(async () => {
          await next.patchFile(
            'app/api/new-export/gamma/route.ts',
            `import { gamma } from '../shared'
import { evaluatedAt } from '../unmodified'

export async function GET() {
  return Response.json({ result: gamma('h'), evaluatedAt })
}
`,
            AsyncResource.bind(async () => {
              // The first request to the new route compiles it, which can take
              // most of the default retry duration.
              await expect(async () => {
                expect(await fetchJson('/api/new-export/gamma')).toEqual({
                  result: 'gamma:h',
                  // The unmodified module should NOT have been re-evaluated
                  evaluatedAt: initial.evaluatedAt,
                })
              }).toPass({ timeout: 10000 })
              expect(
                (await next.get<string>('cliOutput')).slice(outputLengthBeforePatch)
              ).not.toContain('is not a function')
            })
          )
        })
      )
    })

    // `'use cache'` requires Cache Components.
    test('exposes a new `use cache` export to a newly added route handler', async () => {
      await forceGateLazy(next, 'cacheComponents')

      expect(await fetchJson('/api/new-export-cached/alpha')).toEqual({
        result: 'alpha:x',
      })
      const outputLengthBeforePatch = (await next.get<string>('cliOutput')).length

      await next.patchFile(
        'app/api/new-export-cached/shared.ts',
        (content) =>
          content +
          `
export async function gamma(input: string) {
  'use cache'
  return 'gamma:' + input
}
`,
        AsyncResource.bind(async () => {
          await next.patchFile(
            'app/api/new-export-cached/gamma/route.ts',
            `import { gamma } from '../shared'

export async function GET() {
  return Response.json({ result: await gamma('h') })
}
`,
            AsyncResource.bind(async () => {
              await expect(async () => {
                expect(await fetchJson('/api/new-export-cached/gamma')).toEqual({
                  result: 'gamma:h',
                })
              }).toPass({ timeout: 3_000 })
              expect(
                (await next.get<string>('cliOutput')).slice(outputLengthBeforePatch)
              ).not.toContain('is not a function')
            })
          )
        })
      )
    })
  })
})

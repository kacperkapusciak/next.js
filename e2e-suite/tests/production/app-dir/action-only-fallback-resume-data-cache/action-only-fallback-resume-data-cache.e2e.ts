// Ported from test/production/app-dir/action-only-fallback-resume-data-cache/action-only-fallback-resume-data-cache.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

interface ServerReferenceManifest {
  node: Record<string, { exportedName?: string }>
}

test.describe('action-only fallback resume data cache', () => {
  const next = createNextApp({
    source:
      'test/production/app-dir/action-only-fallback-resume-data-cache/action-only-fallback-resume-data-cache.test.ts',
    setup: {
      env: isNextDeploy
        ? {}
        : {
            NEXT_PRIVATE_TEST_HEADERS: '1',
            NEXT_PRIVATE_MINIMAL_MODE: '1',
            TEST_CACHE_HANDLER: '1',
          },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDeploy) {
    test('executes an action that is not bundled by the current route', async ({ browser }) => {
      await openPage(browser, next, '/events/foo/group')

      await browser.locator('#action-ready').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#action-ready')).toHaveText('ready', { timeout: 3_000 })

      await browser.locator('#navigate-home').click({ timeout: 5_000 })
      await expect
        .poll(() => browser.evaluate(() => window.location.pathname), { timeout: 3_000 })
        .toBe('/')

      await browser.locator('#call-retained-action').click({ timeout: 5_000 })
      await browser.locator('#action-result').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#action-result')).toHaveText('cached value', {
        timeout: 3_000,
      })

      expect(await browser.locator('body').textContent()).not.toContain('destination page rendered')
    })

    test('renders the concrete destination after an action revalidates it', async ({ browser }) => {
      await openPage(browser, next, '/concrete/foo')
      await browser.locator('#concrete-cached-value').waitFor({ timeout: 5_000 })
      const cachedValue = await browser.locator('#concrete-cached-value').textContent()

      await browser.locator('#revalidate-concrete').click({ timeout: 5_000 })
      await browser.locator('#concrete-action-result').waitFor({ timeout: 5_000 })
      await expect(async () => {
        expect(await browser.locator('#concrete-action-result').textContent()).toBe(
          'concrete action result'
        )
        expect(await browser.locator('#concrete-destination').textContent()).toBe(
          'concrete destination page rendered: foo'
        )
        expect(await browser.locator('#concrete-cached-value').textContent()).not.toBe(cachedValue)
      }).toPass({ timeout: 3_000 })
    })
  } else {
    async function invokeAction(
      exportedName: string,
      route = '/events/[id]/group',
      pathname = route
    ) {
      const metadata = await next.call<{ postponed: string }>(
        'readJSON',
        `.next/server/app${route}.meta`
      )
      const postponed = metadata.postponed
      expect(postponed).toEqual(expect.any(String))
      // Resume metadata records which params are deferred, not their placeholders.
      expect(postponed).toMatch(/^\d+:\d+\["id"\]\[/)

      const manifest = await next.call<ServerReferenceManifest>(
        'readJSON',
        '.next/server/server-reference-manifest.json'
      )
      const actionId = Object.keys(manifest.node).find(
        (id) => manifest.node[id].exportedName === exportedName
      )
      if (!actionId) {
        throw new Error(`Missing server action: ${exportedName}`)
      }

      // Simulate the request received by the action worker after the platform
      // has selected the dynamic route's fallback and prepended its postponed
      // state to the action body.
      const actionBody = Buffer.from('[]')
      const postponedBody = Buffer.from(postponed)
      return fetch(next.url + pathname, {
        method: 'POST',
        headers: {
          'content-type': 'text/plain;charset=UTF-8',
          'next-action': actionId,
          'x-matched-path': route,
          'x-next-resume-state-length': String(postponedBody.byteLength),
        },
        body: new Uint8Array(Buffer.concat([postponedBody, actionBody])),
      })
    }

    const cliOutput = () => next.get<string>('cliOutput')

    test('handles postponed state on an action-only fallback request', async () => {
      const response = await invokeAction('readCachedValue')

      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/x-component')
      const responseBody = await response.text()
      expect(responseBody).toContain('cached value')
      expect(responseBody).not.toContain('destination page rendered')
    })

    test('renders the concrete destination with postponed state and preserves the action result and revalidation', async () => {
      const outputIndex = (await cliOutput()).length

      // The request has a concrete id, but the injected fallback artifact still
      // records id in its staging mask.
      const response = await invokeAction(
        'revalidateConcretePage',
        '/concrete/[id]',
        '/concrete/foo'
      )

      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/x-component')
      expect(response.headers.get('x-action-revalidated')).toBe('1')
      const responseBody = await response.text()
      expect(responseBody).toContain('concrete action result')
      expect(responseBody).toContain('concrete destination page rendered: foo')

      const output = (await cliOutput()).slice(outputIndex)
      expect(output).toContain('ActionOnlyFallbackCacheHandler::updateTags')
      expect(output).toContain('_N_T_/concrete/foo')
      expect(output).not.toContain('Failed to parse postponed state')
    })

    test('applies pending revalidations without rendering the fallback route when the action calls notFound', async () => {
      const outputIndex = (await cliOutput()).length

      const response = await invokeAction('notFoundAfterRevalidation')

      expect(response.status).toBe(404)
      expect(response.headers.get('content-type')).toContain('text/x-component')
      const responseBody = await response.text()
      expect(responseBody).not.toContain('destination page rendered')

      const output = (await cliOutput()).slice(outputIndex)
      expect(output).toContain('ActionOnlyFallbackCacheHandler::updateTags')
      expect(output).toContain('_N_T_/events/foo/group')
    })
  }
})

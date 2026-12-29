// Ported from test/e2e/app-dir/static-shell-debugging/static-shell-debugging.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { element } from '../element.util.ts'

// TODO(NAR-423): Migrate to Cache Components.
// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// This test skips deployment because env vars that are doubled underscore prefixed
// are not supported. This is also intended to be used in development.
test.describe('static-shell-debugging', { skip: forceGate('!deploy') || forceGate('TODO') }, () => {
  const cacheComponents = Boolean(process.env.__NEXT_CACHE_COMPONENTS)
  const context = {
    cacheComponents,
    debugging: cacheComponents,
  }

  const next = createNextApp({
    source: 'test/e2e/app-dir/static-shell-debugging/static-shell-debugging.test.ts',
    setup: {
      env: {
        __NEXT_EXPERIMENTAL_STATIC_SHELL_DEBUGGING: context.debugging ? '1' : undefined,
      },
      nextConfig: {
        cacheComponents: context.cacheComponents,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (context.debugging && context.cacheComponents) {
    test('should only render the static shell', async () => {
      const res = await fetch(next.url + '/?__nextppronly=1')
      expect(res.status).toBe(200)

      const html = await res.text()
      expect(html).toContain('Fallback')
      expect(html).not.toContain('Dynamic')
    })

    // The __nextppronly query param is currently only supported in dev mode.
    if (isNextDev) {
      test('should skip hydration to avoid blanking out the page', async ({ browser }) => {
        await openPage(browser, next, '/?__nextppronly=1', {
          waitHydration: false,
          recordLogs: true,
        })

        await expect(await element(browser, 'div')).toHaveText('Fallback')

        // Must not log the page error "Error: Connection closed."
        expect(await browserLogs(browser)).toEqual([])
      })
    }
  } else {
    test('should render the full page', async () => {
      const res = await fetch(next.url + '/?__nextppronly=1')
      expect(res.status).toBe(200)

      const html = await res.text()
      expect(html).toContain('Fallback')
      expect(html).toContain('Dynamic')
    })
  }
})

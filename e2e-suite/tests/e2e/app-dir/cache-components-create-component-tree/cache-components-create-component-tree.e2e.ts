// Ported from test/e2e/app-dir/cache-components-create-component-tree/cache-components-create-component-tree.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('hello-world', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/cache-components-create-component-tree/cache-components-create-component-tree.test.ts',
    setup: { skipStart: !isNextDev },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should not indicate there is an error when incidental math.random calls occur during component tree generation during dev', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await overlay(browser).waitForNoRedbox()

      // The redbox assertion is currently unreliable in this test and so this is an additional check to ensure the CLI didn't print anything with `Math.random()` in it.
      expect(await next.get<string>('cliOutput')).not.toContain('Math.random()')
    })
  } else {
    test('should not indicate there is an error when incidental math.random calls occur during component tree generation during build', async () => {
      try {
        await next.call('build')
      } catch (e) {
        console.error('Expected build to Succeed, but it failed.')
        throw e
      }

      expect(await next.get<string>('cliOutput')).not.toContain('Math.random()')
    })
  }
})

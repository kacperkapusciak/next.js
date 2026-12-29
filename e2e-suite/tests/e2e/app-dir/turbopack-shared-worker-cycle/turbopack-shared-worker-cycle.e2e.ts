// Ported from test/e2e/app-dir/turbopack-shared-worker-cycle/turbopack-shared-worker-cycle.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// A SharedWorker that constructs itself is not supported by Turbopack: its
// chunk group is self-contained (so every creator reaches the same instance),
// so the cycle can't be pruned like it is for dedicated workers. Turbopack must
// report an error instead of hanging. Webpack doesn't check this.
test.describe('SharedWorker cycles', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/turbopack-shared-worker-cycle/turbopack-shared-worker-cycle.test.ts',
    setup: {
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('reports an error in dev', async ({ browser }) => {
      await next.call('start')
      await openPage(browser, next, '/')
      await expect(async () => {
        expect(await next.get<string>('cliOutput')).toContain(
          'SharedWorker cycles are not supported'
        )
      }).toPass({ timeout: 3_000 })
    })
  } else {
    // In deploy mode, `next.start()` deploys and builds remotely, which takes
    // longer than the default timeout.
    test('fails the build with an error instead of hanging', async () => {
      expect(
        await next.call('start').then(
          () => 'started',
          () => 'failed'
        )
      ).toBe('failed')
      expect(await next.get<string>('cliOutput')).toContain('SharedWorker cycles are not supported')
    })
  }
})

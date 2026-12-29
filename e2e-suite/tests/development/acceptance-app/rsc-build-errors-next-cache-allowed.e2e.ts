// Ported from test/development/acceptance-app/rsc-build-errors-next-cache-allowed.test.ts
import { test } from '@e2e-dev/web'
import { createSandbox } from '../../../support/overlay.ts'
import { runRscBuildErrorsTests } from './rsc-build-errors.util.ts'

runRscBuildErrorsTests(
  'test/development/acceptance-app/rsc-build-errors-next-cache-allowed.test.ts',
  (next) => {
    test.describe("importing 'next/cache' APIs in a client component", () => {
      test.each([
        'unstable_cache', // useless in client, but doesn't technically error
        'unstable_noStore', // no-op in client, but allowed for legacy reasons
      ])('%s is allowed', async (api, { browser }) => {
        await using sandbox = await createSandbox(
          browser,
          next,
          undefined,
          `/server-with-errors/next-cache-in-client/${api.toLowerCase()}`
        )
        const { session } = sandbox
        await session.waitForNoRedbox()
      })
    })
  }
)

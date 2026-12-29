// Ported from test/development/acceptance-app/rsc-build-errors-next-cache-apis.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createSandbox } from '../../../support/overlay.ts'
import { runRscBuildErrorsTests } from './rsc-build-errors.util.ts'

runRscBuildErrorsTests(
  'test/development/acceptance-app/rsc-build-errors-next-cache-apis.test.ts',
  (next) => {
    test.describe("importing 'next/cache' APIs in a client component", () => {
      test.each(['revalidatePath', 'revalidateTag', 'cacheLife', 'cacheTag'])(
        '%s is not allowed',
        async (api, { browser }) => {
          await using sandbox = await createSandbox(
            browser,
            next,
            undefined,
            `/server-with-errors/next-cache-in-client/${api.toLowerCase()}`
          )
          const { session } = sandbox
          await session.waitForRedbox()
          expect(await session.getRedboxSource()).toContain(
            `You're importing a module that depends on "${api}" into a React Client Component module. This API is only available in Server Components but one of its parents is marked with "use client", so this module is also a Client Component.`
          )
        }
      )
    })
  }
)

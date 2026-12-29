import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, type NextApp } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

/** The wrapper of `rsc-build-errors.util.ts`, shared by every `rsc-build-errors*` file. */
export function runRscBuildErrorsTests(source: string, registerTests: (next: NextApp) => void) {
  test.describe('Error overlay - RSC build errors', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/rsc-build-errors'),
        skipStart: true,
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    registerTests(next)
  })
}

export function registerInvalidReactApiTests(
  next: NextApp,
  packageName: 'react' | 'react-dom',
  apis: readonly string[]
) {
  const fixtureDir = packageName === 'react' ? 'react-apis' : 'react-dom-apis'
  for (const api of apis) {
    test(`should error when ${api} from ${packageName} is used in server component`, async ({
      browser,
    }) => {
      await using sandbox = await createSandbox(
        browser,
        next,
        undefined,
        `/server-with-errors/${fixtureDir}/${api.toLowerCase()}`
      )
      const { session } = sandbox
      await session.waitForRedbox()
      expect(await session.getRedboxSource()).toContain(
        // `Component` has a custom error message
        api === 'Component'
          ? `You’re importing a class component. It only works in a Client Component but none of its parents are marked with "use client", so they're Server Components by default.`
          : `You're importing a module that depends on \`${api}\` into a React Server Component module. This API is only available in Client Components. To fix, mark the file (or its parent) with the \`"use client"\` directive.`
      )
    })
  }
}

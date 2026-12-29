// Ported from test/development/acceptance-app/rsc-build-errors-next-apis.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { isTurbopack } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'
import { runRscBuildErrorsTests } from './rsc-build-errors.util.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

runRscBuildErrorsTests(
  'test/development/acceptance-app/rsc-build-errors-next-apis.test.ts',
  (next) => {
    test.describe('next/root-params', () => {
      test("importing a non-existent getter from 'next/root-params'", async ({ browser }) => {
        await using sandbox = await createSandbox(
          browser,
          next,
          undefined,
          `/server-with-errors/next-root-params/without-flag`
        )
        const { session } = sandbox
        await session.waitForRedbox()
        if (isTurbopack) {
          expect(await session.getRedboxSource()).toContain(
            `Export whatever doesn't exist in target module`
          )
        } else if (isRspack) {
          expect(await session.getRedboxDescription()).toContain(
            `'whatever' is not exported from 'next/root-params'`
          )
        } else {
          expect(await session.getRedboxDescription()).toContain(`whatever) is not a function`)
        }
      })

      test("importing 'next/root-params' in a client component", async ({ browser }) => {
        await using sandbox = await createSandbox(
          browser,
          next,
          undefined,
          `/server-with-errors/next-root-params/in-client`
        )
        const { session } = sandbox
        await session.waitForRedbox()
        expect(await session.getRedboxSource()).toContain(
          `You're importing a module that depends on "next/root-params" into a React Client Component module. This API is only available in Server Components but one of its parents is marked with "use client", so this module is also a Client Component.`
        )
      })

      test("importing 'next/root-params' in a client component in a way that bypasses import analysis", async ({
        browser,
      }) => {
        await using sandbox = await createSandbox(
          browser,
          next,
          undefined,
          `/server-with-errors/next-root-params/in-client-await-import`
        )
        const { session } = sandbox
        await session.waitForRedbox()
        expect(await session.getRedboxSource()).toContain(
          `'next/root-params' cannot be imported from a Client Component module. It should only be used from a Server Component.`
        )
      })
    })

    test.describe("importing 'next/headers' in a client component", () => {
      test('errors when the module is outside the app directory', async ({ browser }) => {
        await using sandbox = await createSandbox(
          browser,
          next,
          new Map([
            [
              'lib/server-only.js',
              outdent`
              import { cookies } from 'next/headers'

              export function getTheme() {
                return cookies().get('theme')
              }
            `,
            ],
            [
              'lib/shared.js',
              outdent`
              import './server-only'

              export const greeting = 'hello'
            `,
            ],
            [
              'app/next-headers-in-client/page.js',
              outdent`
              'use client'

              import { greeting } from '../../lib/shared'

              export default function Page() {
                return <p>{greeting}</p>
              }
            `,
            ],
          ]),
          '/next-headers-in-client'
        )
        const { session } = sandbox
        await session.waitForRedbox()
        // The module lives outside `app/`, but a Client Component pulled it
        // into the App Router graph. The Pages Router is not involved.
        const source = await session.getRedboxSource()
        expect(source).toContain(
          `You're importing a module that depends on "next/headers" into a React Client Component module. This API is only available in Server Components but one of its parents is marked with "use client", so this module is also a Client Component.`
        )
        expect(source).not.toContain('Pages Router')
      })
    })
  }
)

// Ported from test/development/acceptance/server-component-compiler-errors-next-cache-in-pages.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'
import { initialFiles } from './server-component-compiler-errors-in-pages.util.ts'

test.describe('Error Overlay for server components compiler errors in pages', () => {
  const next = createNextApp({
    source:
      'test/development/acceptance/server-component-compiler-errors-next-cache-in-pages.test.ts',
    setup: {
      files: {},
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe("importing 'next/cache' APIs in pages", () => {
    const apis = [
      'revalidatePath',
      'revalidateTag',
      'cacheLife',
      'cacheTag',
      'revalidatePath',
      'revalidateTag',
    ]
    for (const [index, api] of apis.entries()) {
      // The source lists two APIs twice, and e2e needs unique titles.
      const suffix = apis.indexOf(api) === index ? '' : ' (2)'
      test(`${api} is not allowed${suffix}`, async ({ browser }) => {
        await using sandbox = await createSandbox(browser, next, initialFiles)
        const { session } = sandbox

        await next.patchFile(
          'components/Comp.js',
          outdent`
          import { ${api} } from 'next/cache'

          export default function Page() {
            return 'hello world'
          }
        `
        )

        await session.waitForRedbox()
        expect(await session.getRedboxSource()).toMatch(
          `You're importing a module that depends on "${api}". This API is only available in Server Components in the App Router, but you are using it in the Pages Router.`
        )
      })
    }
  })
})

// Ported from test/e2e/app-dir/app-edge/app-edge-invalid-reexport.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'

test.describe('app-dir edge SSR invalid reexport', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-edge/app-edge-invalid-reexport.test.ts',
    setup: {
      files: {
        'app/layout.tsx': fileRef('app/layout.tsx'),
        'app/export': fileRef('app/export'),
        'app/export/inherit/page.tsx':
          "export { default, runtime, preferredRegion } from '../basic/page'",
      },
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should warn or error about the re-export of a pages runtime/preferredRegion config', async ({
    browser,
  }) => {
    if (next.isNextDev) {
      await next.call('start')

      await openPage(browser, next, '/export/inherit')
      // Turbopack is stricter and disallows reexports completely
      // webpack merely warns in the CLI and still serves the page without a redbox
      if (process.env.IS_TURBOPACK_TEST) {
        await expectRedbox(
          browser,
          `
         {
           "description": "Next.js can't recognize the exported \`preferredRegion\` field in route. It mustn't be reexported.",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./app/export/inherit/page.tsx (1:28)
         Error: Next.js can't recognize the exported \`preferredRegion\` field in route. It mustn't be reexported.
         > 1 | export { default, runtime, preferredRegion } from '../basic/page'
             |                            ^^^^^^^^^^^^^^^",
           "stack": [],
         }
        `
        )
      }
    } else if (next.isTurbopack) {
      // Turbopack fails the build, webpack only warns.
      const failed = await next.call('start').then(
        () => false,
        () => true
      )
      expect(failed).toBe(true)
    } else {
      await next.call('start')
    }

    const cliOutput = await next.get<string>('cliOutput')
    expect(cliOutput).toContain(`Next.js can't recognize the exported \`runtime\` field in`)
    expect(cliOutput).toContain(`Next.js can't recognize the exported \`preferredRegion\` field in`)
  })
})

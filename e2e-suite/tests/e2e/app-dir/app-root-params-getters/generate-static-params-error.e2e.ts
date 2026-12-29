// Ported from test/e2e/app-dir/app-root-params-getters/generate-static-params-error.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'

test.describe('app-root-param-getters - generateStaticParams error', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-root-params-getters/generate-static-params-error.test.ts',
    setup: {
      files: fileRef('fixtures/generate-static-params-error'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test.beforeAll(() => next.call('start'))

    test('should error when reading a root param inside the generateStaticParams that defines it - dev', async ({
      browser,
    }) => {
      await openPage(browser, next, '/en/us')

      // TODO: This is not the correct error code.
      await expectRedbox(
        browser,
        `
       {
         "description": "Route /[lang]/[locale] used \`import('next/root-params').lang()\` inside \`generateStaticParams\`, but the \`lang\` parameter was not provided by a parent \`generateStaticParams\`. In \`generateStaticParams\`, root params are only available for segments nested below the segment that provides them.",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/[lang]/[locale]/layout.tsx (16:23) @ generateStaticParams
       > 16 |   const l = await lang()
            |                       ^",
         "stack": [
           "generateStaticParams app/[lang]/[locale]/layout.tsx (16:23)",
         ],
       }
      `
      )
    })
  } else {
    test('should error when reading a root param inside the generateStaticParams that defines it - build', async () => {
      const failed = await next.call('start').then(
        () => false,
        () => true
      )
      expect(failed).toBe(true)
      expect(await next.get<string>('cliOutput')).toContain(
        "Route /[lang]/[locale] used `import('next/root-params').lang()` inside `generateStaticParams`, but the `lang` parameter was not provided by a parent `generateStaticParams`. In `generateStaticParams`, root params are only available for segments nested below the segment that provides them."
      )
    })
  }
})

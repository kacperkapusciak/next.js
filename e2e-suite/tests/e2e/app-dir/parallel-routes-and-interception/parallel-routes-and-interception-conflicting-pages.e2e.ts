// Ported from test/e2e/app-dir/parallel-routes-and-interception/parallel-routes-and-interception-conflicting-pages.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { nextConfigFile } from './parallel-routes-and-interception.util.ts'

test.describe('parallel-routes-and-interception-conflicting-pages', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-and-interception/parallel-routes-and-interception-conflicting-pages.test.ts',
    setup: {
      files: {
        app: fileRef('app'),
        'app/parallel/nested-2/page.js': `
       export default function Page() {
          return 'hello world'
       }
      `,
        'next.config.js': nextConfigFile(),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should gracefully handle when two page segments match the `children` parallel slot', async () => {
    const html = await (await fetch(next.url + '/parallel/nested-2')).text()

    // before adding this file, the page would have matched `/app/parallel/(new)/@baz/nested-2/page`
    // but we've added a more specific page, so it should match that instead
    if (process.env.IS_TURBOPACK_TEST) {
      // TODO: this matches differently in Turbopack because the Webpack loader does some sorting on the paths
      // Investigate the discrepancy in a follow-up. For now, since no errors are being thrown (and since this test was previously ignored in Turbopack),
      // we'll just verify that the page is rendered and some content was matched.
      expect(html).toContain('parallel/(new)/@baz/nested/page')
    } else {
      expect(html).toContain('hello world')
    }
  })
})

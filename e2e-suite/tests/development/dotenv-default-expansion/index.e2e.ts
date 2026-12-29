// Ported from test/development/dotenv-default-expansion/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Dotenv default expansion', () => {
  const next = createNextApp({
    source: 'test/development/dotenv-default-expansion/index.test.ts',
    setup: {
      files: {
        'pages/index.js': `
        export default function Page() { 
          return <p>{process.env.NEXT_PUBLIC_TEST}</p>
        } 
      `,
        '.env': `
        NEXT_PUBLIC_TEST=\${MISSING_KEY:-default}
      `,
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('default')
  })
})

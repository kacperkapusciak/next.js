// Ported from test/e2e/worker-react-refresh/worker-react-refresh.test.tsx
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import packageJson from '../../../../test/e2e/worker-react-refresh/package.json' with { type: 'json' }

test.describe('worker-react-refresh', () => {
  const next = createNextApp({
    source: 'test/e2e/worker-react-refresh/worker-react-refresh.test.tsx',
    setup: { dependencies: packageJson.dependencies },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('does not cause any runtime errors', async ({ browser }) => {
    const pageErrors: string[] = []
    await openPage(browser, next, '/', {
      beforePageLoad: (page) => {
        page.on('pageerror', (error) => {
          pageErrors.push(String(error))
        })
      },
    })

    // If the worker runtime does not implement the React Refresh API (i.e.
    // `register` and `signature`), transformed React code attempts to call it
    // and fails.
    expect(pageErrors).toEqual([])
  })
})

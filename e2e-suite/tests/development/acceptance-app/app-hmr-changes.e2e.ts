// Ported from test/development/acceptance-app/app-hmr-changes.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

test.describe('Error overlay - RSC build errors', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/app-hmr-changes.test.ts',
    setup: {
      files: fileRef('fixtures/app-hmr-changes'),
      dependencies: {
        '@next/mdx': 'workspace:*',
        'react-wrap-balancer': '^0.2.4',
        'react-tweet': '^3.2.0',
        '@mdx-js/react': '^2.3.0',
        tailwindcss: '^3.2.6',
        '@types/react': '^18.0.28',
        '@types/react-dom': '^18.0.10',
        'image-size': '^1.0.2',
        autoprefixer: '^10.4.13',
      },
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: The error overlay is not closed when restoring the working code.
  test.describe('Skipped in webpack', { skip: !isTurbopack && 'needs Turbopack' }, () => {
    test('should handle successive HMR changes with errors correctly', async ({ browser }) => {
      await using sandbox = await createSandbox(
        browser,
        next,
        undefined,
        '/2020/develop-preview-test'
      )
      const { session } = sandbox
      expect(await session.evaluate('document.documentElement.innerHTML')).toContain(
        'A few years ago I tweeted'
      )

      const pagePath = 'app/(post)/2020/develop-preview-test/page.mdx'
      const originalPage = await next.call<string>('readFile', pagePath)

      const break1 = originalPage.replace('break 1', '<Figure>')

      await session.patch(pagePath, break1)

      const break2 = break1.replace('break 2', '<Figure />')

      await session.patch(pagePath, break2)

      for (let i = 0; i < 5; i++) {
        await session.patch(pagePath, break2.replace('break 3', '<Hello />'))

        await session.patch(pagePath, break2)
        await session.waitForRedbox()

        await session.patch(pagePath, break1)

        await session.patch(pagePath, originalPage)
        await session.waitForNoRedbox()
      }

      expect(await session.evaluate('document.documentElement.innerHTML')).toContain(
        'A few years ago I tweeted'
      )
    })
  })
})

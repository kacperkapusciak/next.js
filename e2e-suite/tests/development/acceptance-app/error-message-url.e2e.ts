// Ported from test/development/acceptance-app/error-message-url.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

test.describe('Error overlay - error message urls', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/error-message-url.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should be possible to click url in build error', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    const content = await next.call<string>('readFile', 'app/page.js')

    await session.patch('app/page.js', content + '\nexport function getServerSideProps() {}')

    await session.waitForRedbox()

    const link = browser.locator('[data-nextjs-terminal] a, [data-nextjs-codeframe] a').first()
    await link.waitFor({ timeout: 5_000 })
    await expect(link).toHaveText(
      'https://nextjs.org/docs/app/building-your-application/data-fetching'
    )
    await expect(link).toHaveAttribute(
      'href',
      'https://nextjs.org/docs/app/building-your-application/data-fetching'
    )
  })

  test('should be possible to click url in runtime error', async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'app/page.js',
          outdent`
            'use client'
            export default function Page() {
              return typeof window === 'undefined' ? 'HELLO' : 'WORLD'
            }
          `,
        ],
      ])
    )
    const { session } = sandbox
    await session.openRedbox()

    const link = browser.locator('#nextjs__container_errors__link a').first()
    await link.waitFor({ timeout: 5_000 })
    await expect(link).toHaveText('https://nextjs.org/docs/messages/react-hydration-error')
    await expect(link).toHaveAttribute(
      'href',
      'https://nextjs.org/docs/messages/react-hydration-error'
    )
  })
})

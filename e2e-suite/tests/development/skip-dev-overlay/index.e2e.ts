// Ported from test/development/skip-dev-overlay/index.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('skip dev overlay', () => {
  const next = createNextApp({
    source: 'test/development/skip-dev-overlay/index.test.ts',
    setup: {
      env: { NEXT_PRIVATE_DISABLE_DEV_OVERLAY_UX: '1' },
      nextConfig: {
        logging: {
          browserToTerminal: true,
        },
      },
      files: {
        'app/layout.js': `
        export default function RootLayout({ children }) {
          return (
            <html>
              <body>{children}</body>
            </html>
          )
        }
      `,
        'app/runtime-error/page.js': `
        import RuntimeError from './runtime-error'

        export default function Page() {
          return <RuntimeError />
        }
      `,
        'app/runtime-error/runtime-error.js': `
        'use client'

        import { useEffect, useState } from 'react'

        export default function RuntimeError() {
          const [shouldThrow, setShouldThrow] = useState(false)

          useEffect(() => {
            setShouldThrow(true)
          }, [])

          if (shouldThrow) {
            throw new Error('runtime-skip-dev-overlay')
          }

          return <p>runtime pending</p>
        }
      `,
        'app/build-error/page.js': `
        import Message from './message'

        export default function Page() {
          return <Message />
        }
      `,
        'app/build-error/message.js': `
        'use client'

        export default function Message() {
          return <p id="build-status">build ok</p>
        }
      `,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const cliOutput = () => next.get<string>('cliOutput')

  test('does not render the overlay for a runtime error but still reports recovery', async ({
    browser,
  }) => {
    const outputIndex = (await cliOutput()).length
    await openPage(browser, next, '/runtime-error')

    await expect
      .poll(async () => (await cliOutput()).slice(outputIndex), { timeout: 30_000 })
      .toMatch(/\[browser\][\s\S]*runtime-skip-dev-overlay/)

    expect(
      await browser.evaluate<boolean>(`Boolean(document.querySelector('nextjs-portal'))`)
    ).toBe(false)

    await next.patchFile(
      'app/runtime-error/runtime-error.js',
      `
        'use client'

        export default function RuntimeError() {
          return <p id="runtime-status">runtime recovered</p>
        }
      `
    )

    await browser.locator('#runtime-status').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#runtime-status')).toHaveText('runtime recovered')

    await expect
      .poll(async () => (await cliOutput()).slice(outputIndex), { timeout: 30_000 })
      .toMatch(/Fast Refresh had to perform a full reload due to a runtime error/)

    expect(
      await browser.evaluate<boolean>(`Boolean(document.querySelector('nextjs-portal'))`)
    ).toBe(false)
  })

  test('does not render the overlay for an HMR build error and recovers', async ({ browser }) => {
    await openPage(browser, next, '/build-error')
    await expect(browser.locator('#build-status')).toHaveText('build ok')

    const outputIndex = (await cliOutput()).length
    await next.patchFile(
      'app/build-error/message.js',
      `
        'use client'

        import missing from 'next-missing-dev-overlay-module'

        export default function Message() {
          return <p>{missing}</p>
        }
      `
    )

    await expect
      .poll(async () => (await cliOutput()).slice(outputIndex), { timeout: 30_000 })
      .toMatch(/\[browser\][\s\S]*next-missing-dev-overlay-module/)

    expect(
      await browser.evaluate<boolean>(`Boolean(document.querySelector('nextjs-portal'))`)
    ).toBe(false)

    await next.patchFile(
      'app/build-error/message.js',
      `
        'use client'

        export default function Message() {
          return <p id="build-status">build recovered</p>
        }
      `
    )

    await browser.locator('#build-status').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#build-status')).toHaveText('build recovered')

    expect(
      await browser.evaluate<boolean>(`Boolean(document.querySelector('nextjs-portal'))`)
    ).toBe(false)
  })
})

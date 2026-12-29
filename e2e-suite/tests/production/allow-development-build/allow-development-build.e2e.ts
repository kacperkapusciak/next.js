// Ported from test/production/allow-development-build/allow-development-build.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'

const source = 'test/production/allow-development-build/allow-development-build.test.ts'

test.describe('allow-development-build', () => {
  test.describe('with NODE_ENV set to development', () => {
    const next = createNextApp({
      source,
      setup: {
        env: {
          NODE_ENV: 'development',
        },
        nextConfig: {
          experimental: {
            allowDevelopmentBuild: true,
          },
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should warn about a non-standard NODE_ENV', async () => {
      expect(await next.get('cliOutput')).toContain(
        'You are using a non-standard "NODE_ENV" value in your environment'
      )
    })

    for (const page of ['app-page', 'pages-page']) {
      test(`should show React development errors in ${page}`, async ({ browser }) => {
        await openPage(browser, next, `/${page}`, {
          pushErrorAsConsoleLog: true,
        })

        const hydrationErrors = [
          "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client.",
          "Hydration failed because the server rendered text didn't match the client. As a result this tree will be regenerated on the client.",
          'There was an error while hydrating. Because the error happened outside of a Suspense boundary, the entire root will switch to client rendering.',
        ]
        await expect(async () => {
          const logs = await browserLogs(browser)
          const errorLogs = logs.filter((log) => log.source === 'error')

          expect(
            errorLogs.filter(({ message }) =>
              hydrationErrors.some((error) => message.includes(error))
            ).length,
            `errors in the console: ${JSON.stringify(errorLogs)}`
          ).toBeGreaterThan(0)
        }).toPass({ timeout: 3_000 })
      })
    }
  })

  test.describe('with NODE_ENV not set to development', () => {
    const next = createNextApp({
      source,
      setup: {
        skipStart: true,
        nextConfig: {
          experimental: {
            allowDevelopmentBuild: true,
          },
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should fail the build with a message about not setting NODE_ENV', async () => {
      await next.call('start').catch(() => {})
      expect(await next.get('cliOutput')).toContain(
        "The experimental.allowDevelopmentBuild option requires NODE_ENV to be explicitly set to 'development'"
      )
    })
  })
})

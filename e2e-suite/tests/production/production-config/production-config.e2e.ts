// Ported from test/production/production-config/production-config.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const source = 'test/production/production-config/production-config.test.ts'

test.describe('Production Config Usage', () => {
  test.describe('production mode', () => {
    // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
    // No deploy-specific incompatibility is documented.
    test.describe('with generateBuildId', { skip: forceGate('!deploy') }, () => {
      const next = createNextApp({
        source,
        setup: {
          files: fileRef('fixture-generateBuildId'),
          disableAutoSkewProtection: true,
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should add the custom buildid', async ({ browser }) => {
        await openPage(browser, next, '/')
        await expect(browser.locator('#mounted')).toHaveText(
          /ComponentDidMount executed on client\./
        )

        const html = await browser.evaluate(() => document.documentElement.innerHTML)
        expect(html).toMatch('custom-buildid')
      })
    })

    // This suite controls the local build lifecycle directly, which deployment tests cannot reproduce.
    test.describe('env', { skip: forceGate('!deploy') }, () => {
      const next = createNextApp({ source, setup: { skipStart: true } })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      const buildOutput = async (env: Record<string, string>) => {
        const start = (await next.get<string>('cliOutput')).length
        await next.call('build', { env }).catch(() => {})
        return (await next.get<string>('cliOutput')).slice(start)
      }

      test('should fail with leading __ in env key', async () => {
        expect(await buildOutput({ ENABLE_ENV_FAIL_UNDERSCORE: 'true' })).toMatch(
          /The key "__NEXT_MY_VAR" under/
        )
      })

      test('should fail with NODE_ in env key', async () => {
        expect(await buildOutput({ ENABLE_ENV_FAIL_NODE: 'true' })).toMatch(
          /The key "NODE_ENV" under/
        )
      })

      test('should fail with NEXT_RUNTIME in env key', async () => {
        expect(await buildOutput({ ENABLE_ENV_NEXT_PRESERVED: 'true' })).toMatch(
          /The key "NEXT_RUNTIME" under/
        )
      })

      test('should allow __ within env key', async () => {
        expect(await buildOutput({ ENABLE_ENV_WITH_UNDERSCORES: 'true' })).not.toMatch(
          /The key "SOME__ENV__VAR" under/
        )
      })
    })
  })
})

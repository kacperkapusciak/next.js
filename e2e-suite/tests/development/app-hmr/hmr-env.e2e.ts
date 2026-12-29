// Ported from test/development/app-hmr/hmr-env.test.ts
import { AsyncResource } from 'node:async_hooks'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectText } from '../app-dir/element.util.ts'

const envFile = '.env.development.local'

test.describe(`app-dir hmr-env`, () => {
  const next = createNextApp({
    source: 'test/development/app-hmr/hmr-env.test.ts',
    setup: { files: fileRef('fixtures/default-template'), patchFileDelay: 1000 },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  for (const page of ['node', 'node-module-var', 'edge', 'edge-module-var']) {
    test(`should update server components pages when env files is changed (${page})`, async ({
      browser,
    }) => {
      await openPage(browser, next, `/env/${page}`)
      await expectText(browser, 'p', 'mac')

      await next.patchFile(
        envFile,
        'MY_DEVICE="ipad"',
        AsyncResource.bind(async () => {
          await expectText(browser, 'p', 'ipad', 15_000)
        })
      )

      // ensure it's restored back to "mac" before the next test
      await expectText(browser, 'p', 'mac', 15_000)

      expect(await next.get<string>('cliOutput')).not.toContain('FATAL')
    })
  }
})

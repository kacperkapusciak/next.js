// Ported from test/development/basic/legacy-decorators.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Legacy decorators SWC option', () => {
  test.describe('with extended tsconfig', () => {
    const next = createNextApp({
      source: 'test/development/basic/legacy-decorators.test.ts',
      setup: {
        nextConfig: {
          experimental: { useTypeScriptCli: false },
        },
        files: {
          'tsconfig.json': fileRef('legacy-decorators/tsconfig-extended.json'),
          'tsconfig-base.json': fileRef('legacy-decorators/jsconfig.json'),
          pages: fileRef('legacy-decorators/pages'),
        },
        dependencies: {
          mobx: '6.3.7',
          'mobx-react': '7.2.1',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should compile with legacy decorators enabled from extended config', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await expect(browser.locator('#count')).toHaveText('Current number: 0')
      await browser.locator('#increase').click()
      await expect(browser.locator('#count')).toHaveText(/Current number: 1/, {
        timeout: 30_000,
      })
    })
  })

  test.describe('with base config', () => {
    const next = createNextApp({
      source: 'test/development/basic/legacy-decorators.test.ts',
      setup: {
        files: {
          'jsconfig.json': fileRef('legacy-decorators/jsconfig.json'),
          pages: fileRef('legacy-decorators/pages'),
        },
        dependencies: {
          mobx: '6.3.7',
          'mobx-react': '7.2.1',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should compile with legacy decorators enabled', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect(browser.locator('#count')).toHaveText('Current number: 0')
      await browser.locator('#increase').click()
      await expect(browser.locator('#count')).toHaveText(/Current number: 1/, {
        timeout: 30_000,
      })
    })
  })
})

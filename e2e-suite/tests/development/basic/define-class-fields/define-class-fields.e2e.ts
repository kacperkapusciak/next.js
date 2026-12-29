// Ported from test/development/basic/define-class-fields/define-class-fields.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

test.describe('useDefineForClassFields SWC option', () => {
  const next = createNextApp({
    source: 'test/development/basic/define-class-fields/define-class-fields.test.ts',
    setup: {
      files: fileRef('fixture'),
      dependencies: {
        mobx: '6.3.7',
        '@types/react': 'latest',
        'mobx-react': '7.2.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('tsx should compile with useDefineForClassFields enabled', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#action').first().click()
    await expect(browser.locator('#name').first()).toHaveText(/this is my name: next/, {
      timeout: 30_000,
    })
  })

  test("Initializes resident to undefined after the call to 'super()' when with useDefineForClassFields enabled", async ({
    browser,
  }) => {
    await openPage(browser, next, '/animal')
    await expect(browser.locator('#dog').first()).toHaveText('undefined')
    await expect(browser.locator('#dogDecl').first()).toHaveText('dog')
  })

  async function matchLogs$(browser: Browser) {
    let data_foundLog = false
    let name_foundLog = false

    const logs = await browserLogs(browser)

    logs.forEach((log) => {
      if (log.message.includes('data changed')) {
        data_foundLog = true
      }
      if (log.message.includes('name changed')) {
        name_foundLog = true
      }
    })
    return [data_foundLog, name_foundLog]
  }

  test('set accessors from base classes won’t get triggered with useDefineForClassFields enabled', async ({
    browser,
  }) => {
    await openPage(browser, next, '/derived', { recordLogs: true })
    await matchLogs$(browser).then(([data_foundLog, name_foundLog]) => {
      expect(data_foundLog).toBe(true)
      expect(name_foundLog).toBe(false)
    })
  })
})

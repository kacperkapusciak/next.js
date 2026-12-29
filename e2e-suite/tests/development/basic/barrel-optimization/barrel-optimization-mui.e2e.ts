// Ported from test/development/basic/barrel-optimization/barrel-optimization-mui.test.ts
// Sandbox: webpack
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// This is implemented in Turbopack, but Turbopack doesn't log the module count.
const skip = process.env.IS_TURBOPACK_TEST ? "Turbopack doesn't log the module count" : false

test.describe('Skipped in Turbopack', { skip }, () => {
  test.describe('optimizePackageImports - mui', () => {
    const next = createNextApp({
      source: 'test/development/basic/barrel-optimization/barrel-optimization-mui.test.ts',
      setup: {
        env: {
          NEXT_TEST_MODE: '1',
        },
        files: fileRef('fixture'),
        dependencies: {
          '@mui/material': '5.15.15',
          '@emotion/react': '11.11.1',
          '@emotion/styled': '11.11.0',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should support MUI', async ({ browser }) => {
      // Ensure that MUI is working
      const $ = cheerio.load(await (await fetch(next.url + '/mui')).text())
      expect($('#button').text()).toContain('button')
      expect($('#typography').text()).toContain('typography')

      await openPage(browser, next, '/mui')
      // `waitForNoRedbox` gives the redbox 5 s to appear.
      await setTimeout(5_000)
      expect(
        await browser
          .locator('nextjs-portal [aria-labelledby="nextjs__container_errors_label"]')
          .isVisible()
      ).toBe(false)
    })
  })
})

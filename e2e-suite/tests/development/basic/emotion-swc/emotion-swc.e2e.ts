// Ported from test/development/basic/emotion-swc/emotion-swc.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

test.describe('emotion SWC option', () => {
  const next = createNextApp({
    source: 'test/development/basic/emotion-swc/emotion-swc.test.ts',
    setup: {
      files: fileRef('fixture'),
      dependencies: {
        '@emotion/react': '11.10.4',
        '@emotion/styled': '11.10.4',
        '@emotion/cache': '11.10.3',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have styling from the css prop', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#test-element').waitFor()
    expect(await computedCss(browser, '#test-element', 'background-color')).toBe(
      'rgb(255, 192, 203)'
    )
  })
})

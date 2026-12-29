// Ported from test/e2e/css-features/css-and-styled-jsx.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { computedCss } from '../../../support/page.ts'

test.describe('Ordering with styled-jsx', () => {
  const next = createNextApp({
    source: 'test/e2e/css-features/css-and-styled-jsx.test.ts',
    setup: { files: fileRef('fixtures/with-styled-jsx') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have the correct color (css ordering)', async ({ browser }) => {
    await openPage(browser, next, '/')

    expect(await computedCss(browser, '.my-text', 'color')).toBe('rgb(0, 128, 0)')
  })
})

// Ported from test/e2e/app-dir/scss/missing-partial/missing-partial.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'
import { element } from '../../element.util.ts'

test.describe('missing Sass partial', { skip: !isNextDev && 'development only' }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/scss/missing-partial/missing-partial.test.ts',
    setup: {
      dependencies: { sass: '1.54.0' },
      files: {
        'pages/index.js': `
        import styles from './index.module.scss'
        export default function Page() {
          return <p id="message" className={styles.message}>Sass</p>
        }
      `,
        'pages/index.module.scss': `
        @use './tokens';
        .message { color: tokens.$color; }
      `,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('recovers when the missing partial is created', async ({ browser }) => {
    expect((await fetch(next.url + '/')).status).toBe(500)

    await next.patchFile('pages/_tokens.scss', '$color: rgb(65, 43, 21);')

    await expect
      .poll(async () => (await fetch(next.url + '/')).status, { timeout: 3_000 })
      .toBe(200)
    await openPage(browser, next, '/')
    await element(browser, '#message')
    expect(await computedCss(browser, '#message', 'color')).toBe('rgb(65, 43, 21)')
  })
})

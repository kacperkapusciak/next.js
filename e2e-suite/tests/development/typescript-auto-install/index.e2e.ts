// Ported from test/development/typescript-auto-install/index.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('typescript-auto-install', () => {
  const next = createNextApp({
    source: 'test/development/typescript-auto-install/index.test.ts',
    setup: {
      files: {
        'pages/index.js': `
        export default function Page() {
          return <p>hello world</p>
        }
      `,
      },
      env: {
        // unset CI env as this skips the auto-install behavior
        // being tested
        CI: '',
        CIRCLECI: '',
        GITHUB_ACTIONS: '',
        CONTINUOUS_INTEGRATION: '',
        RUN_ID: '',
        BUILD_NUMBER: '',
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work', async () => {
    const html = await (await fetch(next.url + '/')).text()
    expect(html).toContain('hello world')
  })

  test('should detect TypeScript being added and auto setup', async ({ browser }) => {
    const innerHtml = () => browser.evaluate<string>('document.documentElement.innerHTML')

    await openPage(browser, next, '/')
    const pageContent = await next.call<string>('readFile', 'pages/index.js')

    await expect.poll(innerHtml, { timeout: 30_000 }).toMatch(/hello world/)
    await next.call('renameFile', 'pages/index.js', 'pages/index.tsx')

    await expect
      .poll(async () => stripAnsi(await next.get<string>('cliOutput')), { timeout: 30_000 })
      .toMatch(/We detected TypeScript in your project and created a tsconfig\.json file for you/i)

    await expect.poll(innerHtml, { timeout: 30_000 }).toMatch(/hello world/)
    await next.patchFile('pages/index.tsx', pageContent.replace('hello world', 'hello again'))

    await expect.poll(innerHtml, { timeout: 30_000 }).toMatch(/hello again/)
  })
})

// Ported from test/development/basic/project-directory-rename.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { readFile, rename } from 'fs/promises'
import path from 'path'
import stripAnsi from 'strip-ansi'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'

test.describe(
  'Project Directory Renaming',
  { skip: 'TODO: investigate occasional failure' },
  () => {
    const next = createNextApp({
      source: 'test/development/basic/project-directory-rename.test.ts',
      setup: {
        files: {
          'pages/index.js': `
          export default function Page() {
            return <p>hello world</p>
          }
        `,
        },
        skipStart: true,
        forcedPort: 'random',
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test.beforeAll(async () => {
      await next.call('start')
    })

    test('should detect project dir rename and restart', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate('window.beforeNav = 1')

      const newTestDir = `${next.testDir}-renamed`
      await rename(next.testDir, newTestDir)

      // The source points `next.testDir` at the new directory. The host keeps the
      // old one, so name the page relative to it.
      const page = path.join('..', path.basename(newTestDir), 'pages/index.js')
      const readPage = () => readFile(path.join(newTestDir, 'pages/index.js'), 'utf8')

      await expect
        .poll(async () => stripAnsi(await next.get<string>('cliOutput')), { timeout: 30_000 })
        .toMatch(/Detected project directory rename, restarting in new location/)
      await expect
        .poll(
          async () => ((await browser.evaluate('window.beforeNav')) === 1 ? 'pending' : 'done'),
          {
            timeout: 30_000,
          }
        )
        .toBe('done')
      await overlay(browser).waitForNoRedbox()

      try {
        // should still HMR correctly
        await next.patchFile(page, (await readPage()).replace('hello world', 'hello again'))
        await expect
          .poll(
            async () => {
              if (!(await browser.evaluate('!!window.next'))) {
                await browser.reload()
              }
              return browser.evaluate<string>('document.documentElement.innerHTML')
            },
            { timeout: 30_000 }
          )
          .toMatch(/hello again/)
      } finally {
        await next.patchFile(page, (await readPage()).replace('hello again', 'hello world'))
      }
    })
  }
)

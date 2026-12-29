// Ported from test/development/read-only-source-hmr/test/index.test.ts
import fs from 'node:fs/promises'
import path from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const READ_ONLY_PERMISSIONS = 0o444
const READ_WRITE_PERMISSIONS = 0o644

const pageHello = 'pages/hello.js'

const getBrowserBodyText = (browser: Browser) =>
  browser.evaluate<string>('document.getElementsByTagName("body")[0].innerText')

const expectBodyText = (browser: Browser, text: string) =>
  expect.poll(() => getBrowserBodyText(browser), { timeout: 3_000 }).toContain(text)

test.describe('Read-only source HMR', () => {
  const next = createNextApp({
    source: 'test/development/read-only-source-hmr/test/index.test.ts',
    setup: { files: fileRef('..'), skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.beforeAll(async () => {
    await fs.chmod(path.join(next.testDir, pageHello), READ_ONLY_PERMISSIONS)
    await next.call('start')
  })

  async function patchFileReadOnly(
    filename: string,
    content: (content: string | undefined) => string | undefined,
    runWithTempContent: (context: { newFile: boolean }) => Promise<void>
  ) {
    const filePath = path.join(next.testDir, filename)
    const exists = await fs
      .access(filePath)
      .then(() => true)
      .catch(() => false)

    if (exists) {
      await fs.chmod(filePath, READ_WRITE_PERMISSIONS)
    }

    const previousContent = exists ? await next.call<string>('readFile', filename) : undefined

    const newContent = content(previousContent)
    if (newContent === undefined) {
      if (exists) {
        await fs.rm(filePath, { recursive: true, force: true })
      }
    } else {
      await fs.writeFile(filePath, newContent)
    }

    try {
      if (newContent !== undefined) {
        await fs.chmod(filePath, READ_ONLY_PERMISSIONS)
      }
      await runWithTempContent({ newFile: !exists })
    } finally {
      if (newContent !== undefined) {
        await fs.chmod(filePath, READ_WRITE_PERMISSIONS)
      }
      if (previousContent === undefined) {
        await fs.rm(filePath, { recursive: true, force: true })
      } else {
        await fs.writeFile(filePath, previousContent)
        await fs.chmod(filePath, READ_ONLY_PERMISSIONS)
      }
    }
  }

  test('should detect changes to a page', async ({ browser }) => {
    await openPage(browser, next, '/hello')
    await expectBodyText(browser, 'Hello World')

    await patchFileReadOnly(
      pageHello,
      (content) => content!.replace('Hello World', 'COOL page'),
      () => expectBodyText(browser, 'COOL page')
    )

    await expectBodyText(browser, 'Hello World')
  })

  test('should handle page deletion and subsequent recreation', async ({ browser }) => {
    await openPage(browser, next, '/hello')
    await expectBodyText(browser, 'Hello World')

    await patchFileReadOnly(
      pageHello,
      () => undefined,
      () => expectBodyText(browser, 'This page could not be found')
    )

    await expect(async () => {
      if (!process.env.IS_TURBOPACK_TEST) {
        // webpack doesn't automatically refresh the page when a page is added?
        // Don't wait for subresources while webpack recompiles the restored route,
        // and let retry handle reloads aborted by a concurrent Fast Refresh.
        await livePage()
          .reload({ waitUntil: 'domcontentloaded' })
          .catch(() => {})
      }
      expect(await getBrowserBodyText(browser)).toContain('Hello World')
    }).toPass({ timeout: 3_000 })
  })

  test('should detect a new page', async ({ browser }) => {
    await patchFileReadOnly(
      'pages/new.js',
      () => `
        const New = () => <p>New page</p>

        export default New
      `,
      async () => {
        await openPage(browser, next, '/new')
        await expectBodyText(browser, 'New page')
      }
    )
  })
})

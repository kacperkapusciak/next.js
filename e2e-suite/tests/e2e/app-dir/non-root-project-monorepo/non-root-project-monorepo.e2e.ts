// Ported from test/e2e/app-dir/non-root-project-monorepo/non-root-project-monorepo.test.ts
// Sandbox: webpack
import { readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import {
  createNextApp,
  fileRef,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)
const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

async function render$(next: NextApp, path: string) {
  return cheerio.load(await (await fetch(next.url + path)).text())
}

test.describe('non-root-project-monorepo', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/non-root-project-monorepo/non-root-project-monorepo.test.ts',
    setup: {
      files: {
        apps: fileRef('apps'),
        packages: fileRef('packages'),
        // Deliberately shadows apps/web/content, to pin down which one a
        // `/`-rooted import resolves from.
        content: fileRef('content'),
        'vercel.json': fileRef('vercel.json'),
        'pnpm-workspace.yaml': `packages:
      - 'apps/*'
      - 'packages/*'
      `,
      },
      packageJson: JSON.parse(
        readFileSync(
          new URL(
            '../../../../../test/e2e/app-dir/non-root-project-monorepo/package.json',
            import.meta.url
          ),
          'utf8'
        )
      ),
      buildCommand: 'pnpm build',
      startCommand: isNextDev ? 'pnpm dev' : 'pnpm start',
      installCommand: 'pnpm i',
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  function expectSourceFileUrl(url: string, file: string) {
    if (isNextDeploy) {
      // The build environment's absolute path can vary between deployments.
      const { pathname } = new URL(url)
      const expectedPath = new URL(file, 'file:///apps/web/').pathname
      // Check the raw URL too: parsing alone would percent-encode spaces.
      expect(url).toBe(`file://${pathname}`)
      expect(pathname.slice(-expectedPath.length)).toBe(expectedPath)
      return
    }
    // Turbopack expands Windows 8.3 names (e.g. RUNNER~1) in source paths.
    const testDir =
      process.platform === 'win32' && isTurbopack
        ? realpathSync.native(next.testDir)
        : realpathSync(next.testDir)
    const filePath = path.join(testDir, 'apps/web', file)
    expect(url).toBe(pathToFileURL(filePath).href)
  }

  test.describe('server relative import', () => {
    test('should resolve a `/`-rooted import from the project directory, not the workspace root', async () => {
      // `/content/where` exists both in apps/web (the project directory) and at
      // the workspace root, so the value says which root was used.
      const $ = await render$(next, '/server-relative-import')
      expect($('#where').text()).toBe('FROM-PROJECT-DIR')
    })
  })

  test.describe('monorepo-package', () => {
    test('should work during RSC', async () => {
      const $ = await render$(next, '/monorepo-package-rsc')
      expect($('p').text()).toBe('Hello Typescript')
    })

    test('should work during SSR', async () => {
      const $ = await render$(next, '/monorepo-package-ssr')
      expect($('p').text()).toBe('Hello Typescript')
    })

    test('should work on client-side', async ({ browser }) => {
      await openPage(browser, next, '/monorepo-package-ssr')
      await expect(browser.locator('p').first()).toHaveText('Hello Typescript')
      await overlay(browser).waitForNoRedbox()
      await expect(browser.locator('p').first()).toHaveText('Hello Typescript')
    })
  })

  test.describe('import.meta.url', { skip: forceGate('!deploy || vercel') }, () => {
    test('should work during RSC', async () => {
      const $ = await render$(next, '/import-meta-url-rsc')
      expectSourceFileUrl($('p').text(), 'app/import-meta-url-rsc/page.tsx')
    })

    test('should work during SSR', async () => {
      const $ = await render$(next, '/import-meta-url-ssr')
      expectSourceFileUrl($('p').text(), 'app/import-meta-url-ssr/page.tsx')
    })

    test('should work on client-side', async ({ browser }) => {
      await openPage(browser, next, '/import-meta-url-ssr')
      await overlay(browser).waitForNoRedbox()
      if (isTurbopack) {
        // Turbopack intentionally doesn't expose the full path to the browser bundles
        await expect(browser.locator('p').first()).toHaveText(
          'file:///ROOT/apps/web/app/import-meta-url-ssr/page.tsx'
        )
      } else {
        expectSourceFileUrl(
          (await browser.locator('p').first().textContent())!,
          'app/import-meta-url-ssr/page.tsx'
        )
      }
    })

    // Verifies that non-URL-safe characters in file paths (here: a literal
    // space) are correctly percent-encoded in the resulting `file://` URI.
    test.describe('non-url-safe characters', () => {
      test('should encode special chars during RSC', async () => {
        const $ = await render$(next, '/import-meta-url-encoded-rsc')
        expectSourceFileUrl($('p').text(), 'app/import-meta-url-encoded-rsc/with space.ts')
      })

      test('should encode special chars during SSR', async () => {
        const $ = await render$(next, '/import-meta-url-encoded-ssr')
        expectSourceFileUrl($('p').text(), 'app/import-meta-url-encoded-ssr/with space.ts')
      })

      test('should encode special chars on client-side', async ({ browser }) => {
        await openPage(browser, next, '/import-meta-url-encoded-ssr')
        await overlay(browser).waitForNoRedbox()
        if (isTurbopack) {
          // Turbopack intentionally doesn't expose the full path to the browser bundles
          await expect(browser.locator('p').first()).toHaveText(
            'file:///ROOT/apps/web/app/import-meta-url-encoded-ssr/with%20space.ts'
          )
        } else {
          expectSourceFileUrl(
            (await browser.locator('p').first().textContent())!,
            'app/import-meta-url-encoded-ssr/with space.ts'
          )
        }
      })
    })
  })

  if (isNextDev) {
    test.describe('source-maps', () => {
      test('should work on RSC', async ({ browser }) => {
        await openPage(browser, next, '/source-maps-rsc')
        await overlay(browser).waitForRedbox()

        if (isTurbopack) {
          // TODO the function name should be hidden
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
           "app/separate-file.ts (1:7) @ module evaluation

           > 1 | throw new Error('Expected error')
               |       ^
             2 |"
          `
          )
          await expectInlineSnapshot(
            await overlay(browser).getRedboxCallStack(),
            `
           [
             "module evaluation app/separate-file.ts (1:7)",
             "innerArrowFunction app/source-maps-rsc/page.tsx (13:28)",
             "innerFunction app/source-maps-rsc/page.tsx (10:3)",
             "Page app/source-maps-rsc/page.tsx (4:5)",
           ]
          `
          )
        } else if (isRspack) {
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
           "app/separate-file.ts (1:11) @ eval

           > 1 | throw new Error('Expected error')
               |           ^
             2 |"
          `
          )
          await expectInlineSnapshot(
            await overlay(browser).getRedboxCallStack(),
            `
           [
             "eval app/separate-file.ts (1:11)",
             "<FIXME-file-protocol>",
             "<FIXME-file-protocol>",
             "innerArrowFunction app/source-maps-rsc/page.tsx (14:3)",
             "innerFunction app/source-maps-rsc/page.tsx (10:3)",
             "Page app/source-maps-rsc/page.tsx (4:5)",
           ]
          `
          )
        } else {
          // TODO the function name is incorrect
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
           "app/separate-file.ts (1:11) @ eval

           > 1 | throw new Error('Expected error')
               |           ^
             2 |"
          `
          )
          // TODO(veil): webpack runtime code shouldn't be included in stack trace (see https://linear.app/vercel/issue/NDX-509)
          // TODO(veil): https://linear.app/vercel/issue/NDX-677
          await expectInlineSnapshot(
            await overlay(browser).getRedboxCallStack(),
            `
           [
             "eval app/separate-file.ts (1:11)",
             "<FIXME-file-protocol>",
             "innerArrowFunction app/source-maps-rsc/page.tsx (14:3)",
             "innerFunction app/source-maps-rsc/page.tsx (10:3)",
             "Page app/source-maps-rsc/page.tsx (4:5)",
           ]
          `
          )
        }
      })

      test('should work on SSR', async ({ browser }) => {
        await openPage(browser, next, '/source-maps-ssr')
        await overlay(browser).waitForRedbox()

        if (isTurbopack) {
          // TODO the function name should be hidden
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
           "app/separate-file.ts (1:7) @ module evaluation

           > 1 | throw new Error('Expected error')
               |       ^
             2 |"
          `
          )
          await expectInlineSnapshot(
            await overlay(browser).getRedboxCallStack(),
            `
           [
             "module evaluation app/separate-file.ts (1:7)",
             "innerArrowFunction app/source-maps-ssr/page.tsx (15:28)",
             "innerFunction app/source-maps-ssr/page.tsx (12:3)",
             "Page app/source-maps-ssr/page.tsx (6:5)",
           ]
          `
          )
        } else if (isRspack) {
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
           "app/separate-file.ts (1:7) @ eval

           > 1 | throw new Error('Expected error')
               |       ^
             2 |"
          `
          )
          await expectInlineSnapshot(
            await overlay(browser).getRedboxCallStack(),
            `
           [
             "eval app/separate-file.ts (1:7)",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "innerArrowFunction app/source-maps-ssr/page.tsx (16:3)",
             "innerFunction app/source-maps-ssr/page.tsx (12:3)",
             "Page app/source-maps-ssr/page.tsx (6:5)",
           ]
          `
          )
        } else {
          // TODO the function name should be hidden
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
            "app/separate-file.ts (1:7) @ eval

            > 1 | throw new Error('Expected error')
                |       ^
              2 |"
          `
          )
          // TODO(veil): webpack runtime code shouldn't be included in stack trace (see https://linear.app/vercel/issue/NDX-509)
          await expectInlineSnapshot(
            await overlay(browser).getRedboxCallStack(),
            `
           [
             "eval app/separate-file.ts (1:7)",
             "<FIXME-next-dist-dir>",
             "innerArrowFunction app/source-maps-ssr/page.tsx (16:3)",
             "innerFunction app/source-maps-ssr/page.tsx (12:3)",
             "Page app/source-maps-ssr/page.tsx (6:5)",
           ]
          `
          )
        }
      })

      test('should work on client-side', async ({ browser }) => {
        await openPage(browser, next, '/source-maps-client')
        await overlay(browser).waitForRedbox()

        if (isTurbopack) {
          // TODO the function name should be hidden
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
           "app/separate-file.ts (1:7) @ module evaluation

           > 1 | throw new Error('Expected error')
               |       ^
             2 |"
          `
          )
          await expectInlineSnapshot(
            await overlay(browser).getRedboxCallStack(),
            `
           [
             "module evaluation app/separate-file.ts (1:7)",
             "innerArrowFunction app/source-maps-client/page.tsx (16:28)",
             "innerFunction app/source-maps-client/page.tsx (13:3)",
             "effectCallback app/source-maps-client/page.tsx (7:5)",
           ]
          `
          )
        } else if (isRspack) {
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
           "app/separate-file.ts (1:7) @ eval

           > 1 | throw new Error('Expected error')
               |       ^
             2 |"
          `
          )
          await expectInlineSnapshot(
            await overlay(browser).getRedboxCallStack(),
            `
           [
             "eval app/separate-file.ts (1:7)",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "innerArrowFunction app/source-maps-client/page.tsx (17:3)",
             "innerFunction app/source-maps-client/page.tsx (13:3)",
             "effectCallback app/source-maps-client/page.tsx (7:5)",
           ]
          `
          )
        } else {
          // TODO the function name should be hidden
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
            "app/separate-file.ts (1:7) @ eval

            > 1 | throw new Error('Expected error')
                |       ^
              2 |"
          `
          )
          // TODO(veil): webpack runtime code shouldn't be included in stack trace (see https://linear.app/vercel/issue/NDX-509)
          await expectInlineSnapshot(
            await overlay(browser).getRedboxCallStack(),
            `
           [
             "eval app/separate-file.ts (1:7)",
             "<FIXME-next-dist-dir>",
             "innerArrowFunction app/source-maps-client/page.tsx (17:3)",
             "innerFunction app/source-maps-client/page.tsx (13:3)",
             "effectCallback app/source-maps-client/page.tsx (7:5)",
           ]
          `
          )
        }
      })
    })
  }
})

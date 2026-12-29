// Ported from test/e2e/app-dir/pnpm-workspace-root/pnpm-workspace-root.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// This test checks workspace-root inference from pnpm-workspace.yaml.
// Vercel's builder sets NEXT_PRIVATE_OUTPUT_TRACE_ROOT, bypassing that inference.
// Successful imports and absent warnings would not verify workspace detection.
test.describe('pnpm-workspace-root', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/pnpm-workspace-root/pnpm-workspace-root.test.ts',
    setup: {
      files: {
        'app/layout.tsx': `
        import { ReactNode } from 'react'
        export default function Root({ children }: { children: ReactNode }) {
          return (
            <html>
              <body>{children}</body>
            </html>
          )
        }
      `,
        'app/page.tsx': `
        import { message } from '../../shared/utils'
        export default function Page() {
          return <p>{message}</p>
        }
      `,
        // Write a package-lock.json (npm lockfile, ignored by pnpm) to the application directory
        // directory to create the scenario where multiple "lockfiles" exist.
        'package-lock.json': JSON.stringify({
          name: 'parent-workspace',
          version: '1.0.0',
          lockfileVersion: 3,
        }),
        // Write pnpm-workspace.yaml in the same parent directory.
        // This file should be prioritized over lockfiles when determining root.
        // Note: pnpm-workspace.yaml will be detected by pnpm, but since we also
        // include a proper package.json, it should work correctly.
        '../pnpm-workspace.yaml': 'packages:\n  - "test"\n',
        '../package.json': JSON.stringify({
          name: 'workspace-root',
          private: true,
        }),
        // Shared file outside of the test directory (in the workspace root)
        // This tests that files outside the Next.js app directory but inside
        // the pnpm workspace root can be imported correctly.
        '../shared/utils.ts': `
        export const message = 'hello world'
      `,
      },
      // So that parent files don't leave the isolated testDir
      subDir: 'test',
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should detect root directory from pnpm-workspace.yaml and allow imports from outside app dir', async ({
    browser,
  }) => {
    // The app should start successfully when pnpm-workspace.yaml is present
    // and correctly resolve imports from outside the Next.js app directory
    // (e.g., from ../shared/utils.ts which is in the workspace root)
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('hello world')
  })

  test('should not have multiple lockfiles warning when pnpm-workspace.yaml is present', async () => {
    // When pnpm-workspace.yaml is found, it should be used as the root indicator
    // and we shouldn't see the "multiple lockfiles" warning since pnpm-workspace.yaml
    // is prioritized and acts as the definitive workspace root marker
    expect(await next.get<string>('cliOutput')).not.toMatch(/We detected multiple lockfiles/)
  })
})

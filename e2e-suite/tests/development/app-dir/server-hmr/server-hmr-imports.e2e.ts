// Ported from test/development/app-dir/server-hmr/server-hmr-imports.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { elementText, expectText } from '../element.util.ts'

// Server HMR is a Turbopack-only feature
test.describe('server-hmr', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source: 'test/development/app-dir/server-hmr/server-hmr-imports.test.ts',
    setup: { env: { NEXT_TEST_SERVER_HMR_DIFFING: '1' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('child module accept', () => {
    test('allows child modules to accept hot updates using module.hot.accept', async ({
      browser,
    }) => {
      await openPage(browser, next, '/child-accept')

      // Wait for initial render
      await expectText(browser, '#message', 'Initial message')

      const initialEvalTime = await elementText(browser, '#eval-time')
      expect(initialEvalTime).toMatch(/Module evaluated at: \d+/)

      // Make a change to the child module
      // The child module calls module.hot.accept(), which allows it to
      // accept updates. While pages auto-accept at the top level in server HMR,
      // this test verifies that module.hot.accept() is available and functional
      // in non-page, user-authored child modules.
      await next.patchFile('app/child-module.ts', (content) =>
        content!.replace('Initial message', 'Updated message')
      )

      // Wait for HMR to apply - the child module should accept the update
      await expectText(browser, '#message', 'Updated message')

      // The module should have been re-evaluated (new timestamp)
      const newEvalTime = await elementText(browser, '#eval-time')
      expect(newEvalTime).not.toBe(initialEvalTime)

      // Apply another update to verify the module continues to accept updates
      await next.patchFile('app/child-module.ts', (content) =>
        content!.replace('Updated message', 'Second update')
      )

      await expectText(browser, '#message', 'Second update')
    })
  })

  test.describe('new import', () => {
    test('does not re-evaluate unmodified dependencies when adding a new import', async ({
      browser,
    }) => {
      await openPage(browser, next, '/new-import')

      await expectText(browser, '#greeting', 'hello world')

      const initialDepEvalTime = await elementText(browser, '#dep-eval-time')

      // Add a new import from a file that wasn't previously in the module
      // graph. Entry chunks (page.js) are CJS; without a VersionedContent
      // impl they produce `restart` updates from Turbopack, causing clear()
      // to wipe require.cache and re-evaluate every server module.
      await next.patchFile('app/new-import/page.tsx', (content) => {
        return content!
          .replace(
            'export default function Page() {',
            "import { newModuleValue } from './new-module'\n\nexport default function Page() {"
          )
          .replace(
            '<p id="new-module-value">not imported yet</p>',
            '<p id="new-module-value">{newModuleValue}</p>'
          )
      })

      await expectText(browser, '#new-module-value', 'from-new-module')

      // clear() re-evaluates every server module, which would change
      // depEvalTime. A partial HMR apply only re-evaluates the modified page
      // module, leaving the unmodified dependency untouched.
      const newDepEvalTime = await elementText(browser, '#dep-eval-time')
      expect(newDepEvalTime).toBe(initialDepEvalTime)

      await next.patchFile('app/new-import/page.tsx', (content) => {
        return content!
          .replace(
            "import { newModuleValue } from './new-module'\n\nexport default function Page() {",
            'export default function Page() {'
          )
          .replace(
            '<p id="new-module-value">{newModuleValue}</p>',
            '<p id="new-module-value">not imported yet</p>'
          )
      })

      await expectText(browser, '#new-module-value', 'not imported yet')
    })
  })

  test.describe('dynamic import', () => {
    // A change to a server-side dynamically-imported module renames its chunk
    // (content hash) under server/chunks/. That chunk is not part of the entry
    // chunk's *synchronous* chunk list, so this exercises a different path than
    // the entry-chunk "new import" case above.
    //
    // Two properties are guarded:
    //   1. The change is hot-reflected: the dynamic chunk is reachable through
    //      the entry's async-loader references, which are expanded into the
    //      tracked chunk list, so the module delta rides the merged
    //      ChunkListUpdate and the module is re-instantiated.
    //   2. No restart → clear(): the unmodified synchronous dependency keeps its
    //      evaluation timestamp (detected via dep.ts).
    test('reflects changes to a dynamically-imported module without clear()', async ({
      browser,
    }) => {
      await openPage(browser, next, '/dynamic-import')

      await expectText(browser, '#lazy-value', 'lazy-v0')

      const initialDepEvalTime = await elementText(browser, '#dep-eval-time')

      await next.patchFile('app/dynamic-import/lazy.ts', (content) =>
        content!.replace('lazy-v0', 'lazy-v1')
      )

      // The dynamic import value is hot-updated on the server.
      await expect(async () => {
        const fresh = await fetch(next.url + '/dynamic-import').then((r) => r.text())
        expect(fresh).toContain('lazy-v1')
      }).toPass({ timeout: 3_000 })

      // No clear() fired: the unmodified synchronous dependency keeps its
      // original evaluation timestamp across the update.
      await browser.reload()
      const newDepEvalTime = await elementText(browser, '#dep-eval-time')
      expect(newDepEvalTime).toBe(initialDepEvalTime)

      await next.patchFile('app/dynamic-import/lazy.ts', (content) =>
        content!.replace('lazy-v1', 'lazy-v0')
      )

      await expect(async () => {
        const fresh = await fetch(next.url + '/dynamic-import').then((r) => r.text())
        expect(fresh).toContain('lazy-v0')
      }).toPass({ timeout: 3_000 })
    })

    test('reflects a new import added to a dynamically-imported module without clear()', async ({
      browser,
    }) => {
      await openPage(browser, next, '/dynamic-import')

      await expectText(browser, '#lazy-value', 'lazy-v0')

      const initialDepEvalTime = await elementText(browser, '#dep-eval-time')

      // Add a brand-new module to the dynamically-imported chunk's graph. This
      // changes the dynamic chunk's availability info / content hash, renaming
      // it. This is the dynamic-import analogue of the entry-chunk "new import"
      // case: the new value must be reflected without a restart → clear().
      await next.patchFile('app/dynamic-import/lazy.ts', (content) =>
        content!.replace(
          "export const lazyValue = 'lazy-v0'",
          "import { lazyNewModuleValue } from './lazy-new-module'\n\nexport const lazyValue = lazyNewModuleValue"
        )
      )

      await expect(async () => {
        const fresh = await fetch(next.url + '/dynamic-import').then((r) => r.text())
        expect(fresh).toContain('from-lazy-new-module')
      }).toPass({ timeout: 3_000 })

      // No clear() fired: the unmodified synchronous dependency keeps its
      // original evaluation timestamp across the update.
      await browser.reload()
      const newDepEvalTime = await elementText(browser, '#dep-eval-time')
      expect(newDepEvalTime).toBe(initialDepEvalTime)

      await next.patchFile('app/dynamic-import/lazy.ts', (content) =>
        content!.replace(
          "import { lazyNewModuleValue } from './lazy-new-module'\n\nexport const lazyValue = lazyNewModuleValue",
          "export const lazyValue = 'lazy-v0'"
        )
      )

      await expect(async () => {
        const fresh = await fetch(next.url + '/dynamic-import').then((r) => r.text())
        expect(fresh).toContain('lazy-v0')
      }).toPass({ timeout: 3_000 })
    })
  })

  test.describe('client component hmr', () => {
    test('does not clear() when adding a new client component import', async ({ browser }) => {
      await openPage(browser, next, '/client-component-hmr')

      await expectText(browser, '#greeting', 'hello world')

      const initialDepEvalTime = await elementText(browser, '#dep-eval-time')

      // Add a new client component import. This changes the client-reference
      // manifest and can cause chunk renames. Without filtering manifest
      // chunks from HMR subscriptions, this triggers a spurious restart →
      // clear() that wipes require.cache and re-evaluates all server modules.
      await next.patchFile('app/client-component-hmr/page.tsx', (content) => {
        return content!
          .replace(
            'export default function Page() {',
            "import { ClientGreeting } from './ClientGreeting'\n\nexport default function Page() {"
          )
          .replace(
            '<p id="client-component">not imported yet</p>',
            '<ClientGreeting text="from-client" />'
          )
      })

      await expectText(browser, '#client-greeting', 'from-client')

      // clear() would re-evaluate dep.ts and change its timestamp.
      // A partial HMR apply leaves unmodified server modules untouched.
      const newDepEvalTime = await elementText(browser, '#dep-eval-time')
      expect(newDepEvalTime).toBe(initialDepEvalTime)

      await next.patchFile('app/client-component-hmr/page.tsx', (content) => {
        return content!
          .replace(
            "import { ClientGreeting } from './ClientGreeting'\n\nexport default function Page() {",
            'export default function Page() {'
          )
          .replace(
            '<ClientGreeting text="from-client" />',
            '<p id="client-component">not imported yet</p>'
          )
      })

      await expectText(browser, '#client-component', 'not imported yet')
    })

    test('preserves server module state across multiple client component changes', async ({
      browser,
    }) => {
      await openPage(browser, next, '/client-component-hmr')

      await expectText(browser, '#greeting', 'hello world')

      const initialDepEvalTime = await elementText(browser, '#dep-eval-time')

      await next.patchFile('app/client-component-hmr/page.tsx', (content) => {
        return content!
          .replace(
            'export default function Page() {',
            "import { ClientGreeting } from './ClientGreeting'\n\nexport default function Page() {"
          )
          .replace(
            '<p id="client-component">not imported yet</p>',
            '<ClientGreeting text="first" />'
          )
      })

      await expectText(browser, '#client-greeting', 'first')

      await next.patchFile('app/client-component-hmr/page.tsx', (content) => {
        return content!.replace(
          '<ClientGreeting text="first" />',
          '<ClientGreeting text="second" />'
        )
      })

      await expectText(browser, '#client-greeting', 'second')

      // dep.ts should still have its original timestamp — no clear() fired
      // across either change.
      const newDepEvalTime = await elementText(browser, '#dep-eval-time')
      expect(newDepEvalTime).toBe(initialDepEvalTime)

      await next.patchFile('app/client-component-hmr/page.tsx', (content) => {
        return content!
          .replace(
            "import { ClientGreeting } from './ClientGreeting'\n\nexport default function Page() {",
            'export default function Page() {'
          )
          .replace(
            '<ClientGreeting text="second" />',
            '<p id="client-component">not imported yet</p>'
          )
      })

      await expectText(browser, '#client-component', 'not imported yet')
    })
  })
})

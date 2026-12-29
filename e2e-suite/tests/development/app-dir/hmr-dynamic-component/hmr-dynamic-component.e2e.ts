// Ported from test/development/app-dir/hmr-dynamic-component/hmr-dynamic-component.test.ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function expectDynamicComponent(browser: Browser, text: string, timeout = 3_000) {
  const component = browser.locator('#dynamic-component')
  await component.waitFor({ timeout: 5_000 })
  await expect(component).toContainText(text, { timeout })
}

const getTimeOrigin = (browser: Browser) => browser.evaluate<number>('performance.timeOrigin')

const getColor = (browser: Browser) =>
  browser.evaluate<string>(
    `window.getComputedStyle(document.getElementById('dynamic-component')).color`
  )

test.describe('hmr-dynamic-component', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-dynamic-component/hmr-dynamic-component.test.ts',
    setup: { patchFileDelay: 500 },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should update text in a dynamically-imported client component without a full reload', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const componentPath = join('app', 'components', 'dynamic.tsx')
    const originalContent = await next.call<string>('readFile', componentPath)
    try {
      await expectDynamicComponent(browser, 'Dynamic Component')

      const timeOrigin = await getTimeOrigin(browser)

      const editedContent = originalContent.replace(
        'Dynamic Component',
        'Dynamic Component UPDATED'
      )

      await next.patchFile(componentPath, editedContent)

      await expectDynamicComponent(browser, 'Dynamic Component UPDATED', 10_000)

      // Ensure the page was updated via HMR and not a full reload
      expect(await getTimeOrigin(browser)).toEqual(timeOrigin)
    } finally {
      await next.patchFile(componentPath, originalContent)
    }
  })

  test('should update text via HMR after loading a button-triggered dynamic component', async ({
    browser,
  }) => {
    await openPage(browser, next, '/lazy')
    const componentPath = join('app', 'components', 'dynamic.tsx')
    const originalContent = await next.call<string>('readFile', componentPath)
    try {
      // Click button to trigger the dynamic import
      await browser.locator('#load-button').click()

      await expectDynamicComponent(browser, 'Dynamic Component')

      const timeOrigin = await getTimeOrigin(browser)

      await next.patchFile(
        componentPath,
        originalContent.replace('Dynamic Component', 'Dynamic Component UPDATED')
      )

      await expectDynamicComponent(browser, 'Dynamic Component UPDATED', 10_000)

      // Ensure the page was updated via HMR and not a full reload
      expect(await getTimeOrigin(browser)).toEqual(timeOrigin)
    } finally {
      await next.patchFile(componentPath, originalContent)
    }
  })

  test('should load updated code when button is clicked after a code change', async ({
    browser,
  }) => {
    await openPage(browser, next, '/lazy')
    const componentPath = join('app', 'components', 'dynamic.tsx')
    const originalContent = await next.call<string>('readFile', componentPath)
    try {
      // Patch the file before the dynamic component has been loaded
      await next.patchFile(
        componentPath,
        originalContent.replace('Dynamic Component', 'Dynamic Component PRE-LOADED')
      )

      // Now click the button — the component should load with the updated code
      await browser.locator('#load-button').click()

      await expectDynamicComponent(browser, 'Dynamic Component PRE-LOADED', 10_000)
    } finally {
      await next.patchFile(componentPath, originalContent)
    }
  })

  test('should update styles in a dynamically-imported client component via HMR', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const cssPath = join('app', 'components', 'dynamic.module.css')
    const originalCss = await next.call<string>('readFile', cssPath)
    try {
      await expectDynamicComponent(browser, 'Dynamic Component')

      // Verify initial style
      await expect.poll(() => getColor(browser), { timeout: 3_000 }).toBe('rgb(255, 0, 0)')

      const timeOrigin = await getTimeOrigin(browser)

      await next.patchFile(cssPath, originalCss.replace('color: red', 'color: blue'))

      await expect.poll(() => getColor(browser), { timeout: 10_000 }).toBe('rgb(0, 0, 255)')

      // Ensure the update was via HMR and not a full reload
      expect(await getTimeOrigin(browser)).toEqual(timeOrigin)
    } finally {
      await next.patchFile(cssPath, originalCss)
    }
  })

  if (isTurbopack && isNextDev) {
    test('should not lose an edit while establishing the client HMR subscription', async ({
      browser,
    }) => {
      const componentPath = join('app', 'components', 'dynamic.tsx')
      const absoluteComponentPath = join(next.testDir, componentPath)
      const originalContent = await next.call<string>('readFile', componentPath)
      const graphDirectory = join(next.testDir, 'app', 'components', 'hmr-subscription-race')
      const moduleCount = 800

      mkdirSync(graphDirectory, { recursive: true })
      for (let index = 0; index < moduleCount; index++) {
        writeFileSync(join(graphDirectory, `module-${index}.ts`), `export default ${index}\n`)
      }

      const createComponent = (label: string) => `
'use client'

import styles from './dynamic.module.css'
${Array.from(
  { length: moduleCount },
  (_, index) => `import value${index} from './hmr-subscription-race/module-${index}'`
).join('\n')}

const values = [${Array.from({ length: moduleCount }, (_, index) => `value${index}`).join(', ')}]

export default function Dynamic() {
  return (
    <div id="dynamic-component" className={styles.dynamic}>
      HMR subscription ${label} {values.length}
    </div>
  )
}
`

      try {
        await next.patchFile(componentPath, createComponent('before'))

        const subscriptionPaths = new Set<string>()
        let editTriggered = false
        let pageLoads = 0

        await openPage(browser, next, '/', {
          beforePageLoad(page) {
            page.on('load', () => {
              pageLoads++
            })
            page.on('websocket', (ws) => {
              if (!ws.url().includes('/_next/hmr')) {
                return
              }
              ws.on('framesent', (frame) => {
                const payload =
                  typeof frame.payload === 'string' ? frame.payload : frame.payload.toString('utf8')
                try {
                  const message = JSON.parse(payload)
                  if (
                    message?.type === 'turbopack-subscribe' &&
                    typeof message?.path === 'string' &&
                    message.path.endsWith('.js')
                  ) {
                    subscriptionPaths.add(message.path)
                    if (subscriptionPaths.size === 2 && !editTriggered) {
                      editTriggered = true
                      writeFileSync(absoluteComponentPath, createComponent('after'))
                    }
                  }
                } catch {
                  // Non-JSON frames are unrelated to Turbopack subscriptions.
                }
              })
            })
          },
        })

        await expect(async () => {
          expect(editTriggered).toBe(true)
          expect(await browser.locator('#dynamic-component').textContent()).toContain(
            `HMR subscription after ${moduleCount}`
          )
        }).toPass({ timeout: 10_000 })

        // The edit must arrive through HMR, not a recovery reload.
        expect(pageLoads).toBe(1)
      } finally {
        await next.patchFile(componentPath, originalContent)
      }
    })
  } else {
    test.skip('subscription race is Turbopack development-mode only', () => {})
  }
})

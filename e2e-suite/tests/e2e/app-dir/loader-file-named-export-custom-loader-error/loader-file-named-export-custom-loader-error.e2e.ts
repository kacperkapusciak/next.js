// Ported from test/e2e/app-dir/loader-file-named-export-custom-loader-error/loader-file-named-export-custom-loader-error.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

const source =
  'test/e2e/app-dir/loader-file-named-export-custom-loader-error/loader-file-named-export-custom-loader-error.test.ts'

const errorMessage =
  'images.loaderFile detected but the file is missing default export.\nRead more: https://nextjs.org/docs/messages/invalid-images-config'

async function testDev(browser: Browser, error: string) {
  await overlay(browser).waitForRedbox()
  expect(await overlay(browser).getRedboxHeader()).toContain(error)
}

test.describe('Error test if the loader file export a named function', () => {
  test.describe('in Development', () => {
    test.describe('development only', { skip: !isNextDev && 'development only' }, () => {
      const next = createNextApp({ source })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should show the error when using `Image` component', async ({ browser }) => {
        await openPage(browser, next, '/')
        await testDev(browser, errorMessage)
      })

      test('should show the error when using `getImageProps` method', async ({ browser }) => {
        await openPage(browser, next, '/get-img-props')
        await testDev(browser, errorMessage)
      })
    })
  })

  test.describe('in Build and Start', { skip: forceGate('!dev') }, () => {
    const next = createNextApp({ source, setup: { skipStart: true } })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should show the build error', async () => {
      const startError = await next.call('start').then(
        () => undefined,
        (error: Error) => error
      )
      expect(startError).toBeDefined()
      expect(await next.get<string>('cliOutput')).toContain(errorMessage)
    })
  })
})

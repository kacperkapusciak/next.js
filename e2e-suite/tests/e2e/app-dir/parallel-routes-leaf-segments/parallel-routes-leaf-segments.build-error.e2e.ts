// Ported from test/e2e/app-dir/parallel-routes-leaf-segments/parallel-routes-leaf-segments.build-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('parallel-routes-leaf-segments-build-error', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-leaf-segments/parallel-routes-leaf-segments.build-error.test.ts',
    setup: { files: fileRef('fixtures/build-error'), skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let buildError: unknown

  if (isNextDev) {
    test.beforeAll(async () => {
      await next.call('start')
    })
  } else {
    test.beforeAll(async () => {
      try {
        await next.call('start')
      } catch (error) {
        buildError = error
      }
    })
  }

  test.describe('Non-leaf segment with child routes', () => {
    test('should throw MissingDefaultParallelRouteError for @header slot', async ({ browser }) => {
      if (isNextDev) {
        await openPage(browser, next, '/with-children/child', { recordLogs: true })
        await overlay(browser).waitForRedbox()

        await expect(async () => {
          const logs = await browserLogs(browser)
          expect(logs).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                message: expect.stringContaining('/with-children/@header/default.js'),
              }),
            ])
          )
        }).toPass({ timeout: 3_000 })
      } else {
        expect(buildError).toBeDefined()
        await expect
          .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
          .toContain('/with-children/@header/default.js')
      }
    })
  })

  test.describe('Non-leaf segment with route groups and child routes', () => {
    test('should throw MissingDefaultParallelRouteError for parallel slots', async ({
      browser,
    }) => {
      if (isNextDev) {
        await openPage(browser, next, '/with-groups-and-children/nested', { recordLogs: true })
        await overlay(browser).waitForRedbox()

        await expect(async () => {
          const logs = await browserLogs(browser)
          expect(logs).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                message: expect.stringContaining(
                  '/with-groups-and-children/(dashboard)/(overview)/@metrics/default.js'
                ),
              }),
            ])
          )
        }).toPass({ timeout: 3_000 })
      } else {
        expect(buildError).toBeDefined()
        await expect
          .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
          .toContain('/with-groups-and-children/(dashboard)/(overview)/@metrics/default.js')
      }
    })
  })
})

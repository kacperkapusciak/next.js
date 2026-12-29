// Ported from test/e2e/app-dir/app-client-cache/client-cache-experimental-static.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'
import {
  browserConfigWithFixedTime,
  click,
  clickAndRead,
  fastForward,
  readText,
  waitForElement,
} from './client-cache.util.ts'

const { findAllTelemetryEvents } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')
const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

export function registerStaticStaleTimeTests(source: string) {
  test.describe('static: 180', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/regular'),
        nextConfig: {
          experimental: { staleTimes: { static: 180 } },
        },
        env: {
          NEXT_TELEMETRY_DEBUG: '1',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    if (isNextDev) {
      // since the router behavior is different in development mode (no viewport prefetching + liberal revalidation)
      // we only check the production behavior
      test('should skip dev', () => {})
      return
    }

    test.describe('prefetch={true}', () => {
      test('should use the custom static override time (3 minutes)', async ({ browser }) => {
        await openPage(browser, next, '/', browserConfigWithFixedTime)

        // Wait for the prefetch to complete before clicking
        await waitForIdleNetwork()

        let initialRandomNumber = await clickAndRead(
          browser,
          '[href="/0?timeout=0"]',
          '#random-number'
        )

        await click(browser, '[href="/"]')

        let newRandomNumber = await clickAndRead(browser, '[href="/0?timeout=0"]', '#random-number')

        expect(initialRandomNumber).toBe(newRandomNumber)

        await fastForward(browser, 30 * 1000) // fast forward 30 seconds

        await click(browser, '[href="/"]')

        newRandomNumber = await clickAndRead(browser, '[href="/0?timeout=0"]', '#random-number')

        expect(initialRandomNumber).toBe(newRandomNumber)

        await fastForward(browser, 3 * 60 * 1000) // fast forward 3 minutes

        await click(browser, '[href="/"]')

        newRandomNumber = await clickAndRead(browser, '[href="/0?timeout=0"]', '#random-number')

        expect(initialRandomNumber).not.toBe(newRandomNumber)
      })
    })

    test.describe('prefetch={undefined} - default', () => {
      test('should re-use the loading boundary for the custom static override time (3 minutes)', async ({
        browser,
      }) => {
        await openPage(browser, next, '/', browserConfigWithFixedTime)

        // Wait for initial prefetch to complete before clicking
        await waitForIdleNetwork()

        const loadingRandomNumber = await clickAndRead(
          browser,
          '[href="/1?timeout=1000"]',
          '#loading'
        )

        await fastForward(browser, 2 * 60 * 1000) // fast forward 2 minutes

        await click(browser, '[href="/"]')

        await waitForElement(browser, '[href="/1?timeout=1000"]')
        await waitForIdleNetwork()

        let newLoadingNumber = await clickAndRead(browser, '[href="/1?timeout=1000"]', '#loading')

        expect(loadingRandomNumber).toBe(newLoadingNumber)

        await fastForward(browser, 2 * 60 * 1000) // fast forward 2 minutes

        await click(browser, '[href="/"]')

        // Wait for link to be visible (triggers prefetch), then wait for prefetch to complete
        await waitForElement(browser, '[href="/1?timeout=1000"]')
        await waitForIdleNetwork()

        newLoadingNumber = await clickAndRead(browser, '[href="/1?timeout=1000"]', '#loading')

        expect(loadingRandomNumber).not.toBe(newLoadingNumber)
      })
    })

    // Deploy mode exclusion: This nested suite reads telemetry events from the
    // local Next.js CLI output.
    if (!isNextDeploy) {
      test.describe('telemetry', () => {
        test('should send staleTimes feature usage event', async () => {
          const events = findAllTelemetryEvents(
            await next.get<string>('cliOutput'),
            'NEXT_CLI_SESSION_STARTED'
          )
          expect(events).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                staticStaleTime: 180,
                dynamicStaleTime: null,
              }),
            ])
          )
        })
      })
    }
  })

  test.describe('dynamic: 0, static: 0', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/regular'),
        nextConfig: {
          experimental: { staleTimes: { dynamic: 0, static: 0 } },
        },
        env: {
          NEXT_TELEMETRY_DEBUG: '1',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // dev doesn't support prefetch={true}, so this just performs a basic test to make sure data is fresh on each navigation
    test('should trigger a loading state before fetching the page, followed by fresh data on every subsequent navigation', async ({
      browser,
    }) => {
      await openPage(browser, next, '/', browserConfigWithFixedTime)

      // Wait for initial prefetch to complete before clicking
      await waitForIdleNetwork()

      // this test introduces an artificial delay in rendering the requested page, so we verify a loading state is rendered
      await click(browser, '[href="/1?timeout=1000"]')
      await waitForElement(browser, '#loading')

      const initialRandomNumber = await readText(browser, '#random-number', 10_000)

      await click(browser, '[href="/"]')

      await fastForward(browser, 5 * 1000) // fast forward 5 seconds

      const newRandomNumber = await clickAndRead(
        browser,
        '[href="/1?timeout=1000"]',
        '#random-number'
      )

      expect(initialRandomNumber).not.toBe(newRandomNumber)
    })

    test.describe('without a loading boundary', () => {
      test('should get fresh data on every subsequent navigation', async ({ browser }) => {
        await openPage(browser, next, '/without-loading', browserConfigWithFixedTime)

        const initialRandomNumber = await clickAndRead(
          browser,
          '[href="/without-loading/1?timeout=1000"]',
          '#random-number'
        )

        await click(browser, '[href="/without-loading"]')

        const newRandomNumber = await clickAndRead(
          browser,
          '[href="/without-loading/1?timeout=1000"]',
          '#random-number'
        )

        expect(initialRandomNumber).not.toBe(newRandomNumber)
      })
    })
  })
}

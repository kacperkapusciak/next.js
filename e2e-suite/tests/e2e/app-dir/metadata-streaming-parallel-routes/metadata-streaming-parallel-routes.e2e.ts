// Ported from test/e2e/app-dir/metadata-streaming-parallel-routes/metadata-streaming-parallel-routes.test.ts
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { expectGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

const parallelMetadataBundleMarker = 'Expected at least one metadata branch'
const legacyMetadataBundleMarker = '__nextError'

async function directoryContains(directory: string, expected: string): Promise<boolean> {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (await directoryContains(entryPath, expected)) {
        return true
      }
    } else if (
      entry.isFile() &&
      (entry.name.endsWith('.js') || entry.name.endsWith('.map')) &&
      (await readFile(entryPath, 'utf8')).includes(expected)
    ) {
      return true
    }
  }

  return false
}

function runMetadataStreamingTests(parallelRouteMetadata: boolean) {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/metadata-streaming-parallel-routes/metadata-streaming-parallel-routes.test.ts',
    setup: {
      nextConfig: {
        experimental: {
          parallelRouteMetadata,
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) =>
    cheerio.load(await (await fetch(next.url + path)).text())

  // The deploy harness does not expose the emitted server bundle.
  test(
    'should only bundle the selected metadata resolution implementation',
    { fail: expectGate('!deploy') },
    async () => {
      await fetch(next.url + '/parallel-routes')

      const serverDirectory = join(next.testDir, next.distDir, 'server')
      const [hasParallelMetadata, hasLegacyMetadata] = await Promise.all([
        directoryContains(serverDirectory, parallelMetadataBundleMarker),
        directoryContains(serverDirectory, legacyMetadataBundleMarker),
      ])

      expect(hasParallelMetadata).toBe(parallelRouteMetadata)
      expect(hasLegacyMetadata).toBe(!parallelRouteMetadata)
    }
  )

  test('should only insert metadata once for parallel routes when slots match', async ({
    browser,
  }) => {
    await openPage(browser, next, '/parallel-routes')

    expect(await browser.locator('title').count()).toBe(1)
    await expect(browser.locator('title')).toHaveText('parallel title')

    const $ = await render$('/parallel-routes')
    expect($('title').length).toBe(1)
    // We can't ensure if it's inserted into head or body since it's a race condition,
    // where sometimes the metadata can be suspended.
    expect($('title').text()).toBe('parallel title')

    // validate behavior remains the same on client navigations
    await browser.locator('[href="/parallel-routes/test-page"]').click({ timeout: 5_000 })

    await expect(browser.locator('title').first()).toContainText('Dynamic api', { timeout: 3_000 })

    expect(await browser.locator('title').count()).toBe(1)
  })

  test('should only insert metadata once for parallel routes when there is a missing slot', async ({
    browser,
  }) => {
    await openPage(browser, next, '/parallel-routes')
    await browser.locator('[href="/parallel-routes/no-bar"]').click({ timeout: 5_000 })

    // Wait for navigation is finished and metadata is updated
    await expect(browser.locator('title').first()).toContainText('Dynamic api', { timeout: 3_000 })

    await expect(browser.locator('title')).toHaveCount(1, { timeout: 3_000 })
  })

  test('should still render metadata if children is not rendered in parallel routes layout', async ({
    browser,
  }) => {
    await openPage(browser, next, '/parallel-routes-default')

    expect(await browser.locator('title').count()).toBe(1)
    await expect(browser.locator('title')).toHaveText('parallel-routes-default layout title')

    const $ = await render$('/parallel-routes-default')
    expect($('title').length).toBe(1)
    expect($('title').text()).toBe('parallel-routes-default layout title')
  })

  if (!parallelRouteMetadata) return

  test('should prefer children when it defines metadata', async ({ browser }) => {
    const $ = await render$('/parallel-routes/metadata-conflict')
    expect($('title').text()).toBe('children title')

    await openPage(browser, next, '/parallel-routes/metadata-conflict')
    await expect(browser.locator('title').first()).toHaveText('children title')
    expect(await browser.locator('title').count()).toBe(1)
  })

  test('should prefer a named slot when children does not define metadata', async () => {
    const $ = await render$('/parallel-routes/metadata-slot-only')
    const icons = $('link[rel="icon"]')
      .map((_, element) => $(element).attr('href'))
      .get()

    expect(icons).toContain(expect.stringContaining('/parallel-routes/metadata-slot-only/icon'))
  })

  test('should ignore metadata errors from unrendered slots', async () => {
    const outputIndex = (await next.get<string>('cliOutput')).length
    const $ = await render$('/conditional-slot')

    expect($('title').text()).toBe('conditional children title')
    expect($('#conditional-children').text()).toBe('conditional children')
    expect($('.next-error-h1').length).toBe(0)

    if (!isNextDeploy) {
      await expect(async () => {
        const output = (await next.get<string>('cliOutput')).slice(outputIndex)
        expect(output).toContain('unrendered slot metadata error')
        expect(output).toContain('unrendered slot image metadata error')
        expect(output).toContain('unrendered slot viewport error')
        expect(output).not.toContain('Array.map (<anonymous>)')
        expect(output).not.toContain('Function.all (<anonymous>)')
      }).toPass({ timeout: 3_000 })
    }
  })

  test('should start generators in every branch before their parent resolves', async () => {
    const $ = await render$('/eager-generation')

    expect($('title').text()).toBe('eager children title')
    expect($('meta[name="description"]').attr('content')).toBe(
      'parallel generators started eagerly'
    )
    expect($('meta[name="color-scheme"]').attr('content')).toBe('dark')
    expect($('#eager-children').text()).toBe('eager children')
    expect($('#eager-slot').text()).toBe('eager slot')
  })

  test('should replay a viewport error without waiting for metadata in the same outlet', async ({
    browser,
  }) => {
    await openPage(browser, next, '/outlet-error-start')
    await browser.locator('#independent-outlet-errors-link').click({ timeout: 5_000 })

    await browser.locator('#outlet-viewport-error').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#outlet-viewport-error')).toHaveText(
      'viewport error reached boundary',
      { timeout: 3_000 }
    )
  })

  test('should prefer the deeper named slot metadata', async () => {
    const $ = await render$('/metadata-selection/deepest')
    expect($('title').text()).toBe('foo deeper title')
  })

  test('should use lexical slot order to break depth ties', async () => {
    const $ = await render$('/metadata-selection/lexical')
    expect($('title').text()).toBe('bar lexical title')
  })

  test('should prefer a real named slot over an implicit children fallback', async ({
    browser,
  }) => {
    // first page is /parallel-routes-no-children/first,
    // second page is /parallel-routes-no-children/second
    // navigating between them should change the title metadata
    await openPage(browser, next, '/parallel-routes-no-children/first')
    await expect(browser.locator('title').first()).toHaveText('first page - @bar', {
      timeout: 3_000,
    })
    // go to second page
    await browser
      .locator('[href="/parallel-routes-no-children/second"]')
      .click({ timeout: 5_000 })
    // wait for navigation to finish
    await browser.locator('#bar-page').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#bar-page')).toHaveText('test-page @bar - 2', { timeout: 3_000 })
    await expect(browser.locator('title').first()).toHaveText('second page - @bar')
  })
}

for (const parallelRouteMetadata of [false, true]) {
  test.describe(`app-dir - metadata-streaming (parallelRouteMetadata: ${parallelRouteMetadata})`, () => {
    runMetadataStreamingTests(parallelRouteMetadata)
  })
}

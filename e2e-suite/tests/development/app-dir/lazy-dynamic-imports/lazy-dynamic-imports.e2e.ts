// Ported from test/development/app-dir/lazy-dynamic-imports/lazy-dynamic-imports.test.ts
// Sandbox: fresh
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { computedCss } from '../../../../support/page.ts'

const source = 'test/development/app-dir/lazy-dynamic-imports/lazy-dynamic-imports.test.ts'

/** `browser.elementByCss()`: the first match, once it is visible. */
async function elementByCss(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element
}

async function expectText(browser: Browser, selector: string, text: string) {
  await expect(await elementByCss(browser, selector)).toHaveText(text, { timeout: 3_000 })
}

const readChunkPaths = (browser: Browser) =>
  browser.evaluate(() => [
    ...new Set(
      performance
        .getEntriesByType('resource')
        .map((entry) => new URL(entry.name).pathname)
        .filter((pathname) => pathname.endsWith('.js'))
    ),
  ])

const readActivationKeys = (browser: Browser) =>
  browser.evaluate(() => [
    ...new Set(
      performance
        .getEntriesByType('resource')
        .map((entry) => entry.name.match(/lazy-compilation-([0-9a-f]{16})/)?.[1])
        .filter((key) => key !== undefined)
    ),
  ])

const readTimeOrigin = (browser: Browser) => browser.evaluate(() => performance.timeOrigin)

const readColor = (browser: Browser, selector: string) => computedCss(browser, selector, 'color')

test.describe('lazy-dynamic-imports', { skip: !isTurbopack && 'needs Turbopack' }, () => {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const fetchText = async (pathname: string) => (await fetch(new URL(pathname, next.url))).text()
  const readFile = (filename: string) => next.call<string>('readFile', filename)

  // `assetsContaining` of `lazy-dynamic-imports.util.ts`.
  async function assetsContaining(
    marker: string,
    outputDir: 'static' | 'server' = 'static'
  ): Promise<string[]> {
    const root = path.join(next.testDir, next.distDir, outputDir)
    const matches: string[] = []

    async function walk(dir: string) {
      for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        const entryPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          await walk(entryPath)
        } else if (
          // The dev server may rewrite a chunk while we are walking it.
          (await fs.readFile(entryPath, 'utf8').catch(() => '')).includes(marker)
        ) {
          matches.push(entryPath)
        }
      }
    }

    await walk(root)
    return matches
  }

  test('activates a dynamic import over HTTP and keeps Fast Refresh working', async ({
    browser,
  }) => {
    const targetPath = path.join('app', 'target.tsx')
    const originalTarget = await readFile(targetPath)

    expect(await fetchText('/server-import')).toContain('server-dynamic-import')
    expect(await fetchText('/server-next-dynamic')).toContain('server-next-dynamic')
    expect((await fetch(next.url + '/untouched')).status).toBe(200)

    await openPage(browser, next, '/')

    await expectText(browser, '#eager', 'eager-marker-7c2a')
    await expectText(browser, '#eager-shared', 'shared-dependency-marker-b31f')
    const initialChunkPaths = await readChunkPaths(browser)
    const initialChunkContents = await Promise.all(initialChunkPaths.map(fetchText))
    expect(
      initialChunkContents.some((content) => content.includes('shared-dependency-marker-b31f'))
    ).toBe(true)

    await (await elementByCss(browser, '#load-overlap')).click()
    await expectText(browser, '#overlap-result', 'shared-dependency-marker-b31f')
    const chunksAfterOverlap = await readChunkPaths(browser)
    const overlapChunkPaths = chunksAfterOverlap.filter(
      (chunkPath) => !initialChunkPaths.includes(chunkPath)
    )
    expect(overlapChunkPaths).not.toHaveLength(0)
    const overlapChunkContents = await Promise.all(overlapChunkPaths.map(fetchText))
    expect(
      overlapChunkContents.some((content) => content.includes('shared-dependency-marker-b31f'))
    ).toBe(false)

    expect(await assetsContaining('lazy-marker-9a4e')).toHaveLength(0)
    expect(await assetsContaining('color: green')).toHaveLength(0)
    expect(await assetsContaining('untouched-marker-2d8c')).toHaveLength(0)
    // A valid-looking activation path that no lazy proxy owns falls through to the static handler.
    expect(
      (
        await fetch(
          next.url + '/_next/static/chunks/not-a-lazy-chunk-lazy-compilation-0123456789abcdef.js'
        )
      ).status
    ).toBe(404)

    const initialTimeOrigin = await readTimeOrigin(browser)
    await (await elementByCss(browser, '#load')).click()
    await expectText(browser, '#target', 'lazy-marker-9a4e')
    await expectText(browser, '#lazy-shared', 'shared-dependency-marker-b31f')
    const loadedChunkPaths = await readChunkPaths(browser)
    const lazyChunkPaths = loadedChunkPaths.filter(
      (chunkPath) => !chunksAfterOverlap.includes(chunkPath)
    )
    expect(lazyChunkPaths).not.toHaveLength(0)
    const lazyChunkContents = await Promise.all(lazyChunkPaths.map(fetchText))
    expect(lazyChunkContents.some((content) => content.includes('lazy-marker-9a4e'))).toBe(true)
    expect(
      lazyChunkContents.some((content) => content.includes('shared-dependency-marker-b31f'))
    ).toBe(false)
    expect(await readColor(browser, '#target')).toBe('rgb(0, 128, 0)')
    expect(await assetsContaining('lazy-marker-9a4e')).not.toHaveLength(0)
    expect(await assetsContaining('color: green')).not.toHaveLength(0)
    expect(await assetsContaining('untouched-marker-2d8c')).toHaveLength(0)
    expect(await readTimeOrigin(browser)).toBe(initialTimeOrigin)

    await (await elementByCss(browser, '#run-action')).click()
    await expectText(browser, '#action-result', 'lazy-action-result')

    const targetAsset = (await assetsContaining('lazy-marker-9a4e')).find((asset) =>
      asset.endsWith('.js')
    )
    expect(targetAsset).toBeDefined()
    const sourceMapResponse = await fetch(
      `${next.url}/__nextjs_source-map?filename=${encodeURIComponent(targetAsset!)}`
    )
    expect(sourceMapResponse.status).toBe(200)
    expect(await sourceMapResponse.json()).toHaveProperty('version', 3)

    const timeOrigin = await readTimeOrigin(browser)
    try {
      await next.patchFile(targetPath, originalTarget.replace('lazy-marker-9a4e', 'updated-marker'))
      await expectText(browser, '#target', 'updated-marker')
      expect(await readTimeOrigin(browser)).toBe(timeOrigin)
    } finally {
      await next.patchFile(targetPath, originalTarget)
    }
  })

  test('does not parse a dynamic import target before activation', async ({ browser }) => {
    const targetPath = path.join('app', 'parse-error', 'parse-error-target.ts')
    const demoPath = path.join('app', 'parse-error', 'parse-error-demo.tsx')
    const originalTarget = await readFile(targetPath)
    const originalDemo = await readFile(demoPath)

    try {
      await next.patchFile(
        targetPath,
        `export const parseError = 'parse-error-proves-target-was-analyzed'
export const invalid = ;`
      )
      await openPage(browser, next, '/parse-error')

      await expectText(browser, '#parse-error-idle', 'not parsed')

      await next.patchFile(demoPath, originalDemo.replace('not parsed', 'still not parsed'))
      await expectText(browser, '#parse-error-idle', 'still not parsed')
      expect(
        await browser.evaluate(() =>
          Boolean(
            document
              .querySelector('nextjs-portal')
              ?.shadowRoot?.querySelector('[data-nextjs-dialog]')
          )
        )
      ).toBe(false)

      const outputIndex = (await next.get<string>('cliOutput')).length
      await (await elementByCss(browser, '#load-parse-error')).click()
      await expect
        .poll(async () => (await next.get<string>('cliOutput')).slice(outputIndex), {
          timeout: 3_000,
        })
        .toContain('parse-error-proves-target-was-analyzed')
      const errorSource = browser
        .locator(
          'nextjs-portal [aria-labelledby="nextjs__container_errors_label"] >> [data-nextjs-codeframe], [data-nextjs-terminal]'
        )
        .filter({ hasText: 'parse-error-proves-target-was-analyzed' })
      // `innerText()` waited for the element with the old page's default timeout.
      await errorSource.waitFor({ state: 'attached', timeout: 60_000 })
      await expect(errorSource).toContainText('parse-error-proves-target-was-analyzed', {
        timeout: 3_000,
      })
    } finally {
      await next.patchFile(targetPath, originalTarget)
      await next.patchFile(demoPath, originalDemo)
    }
  })

  test('parses a client next/dynamic target before it is rendered', async ({ browser }) => {
    const targetPath = path.join('app', 'client-next-dynamic', 'target.tsx')
    const originalTarget = await readFile(targetPath)

    try {
      await next.patchFile(targetPath, `${originalTarget}\nexport const invalid = ;`)
      await openPage(browser, next, '/client-next-dynamic')

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxSource()).toContain(
        './app/client-next-dynamic/target.tsx'
      )
    } finally {
      await next.patchFile(targetPath, originalTarget)
    }
  })

  test('preloads CSS for an SSR-rendered next/dynamic component', async () => {
    const $ = cheerio.load(await fetchText('/next-dynamic-css'))
    const href = $('link[rel="stylesheet"][data-precedence="dynamic"]').attr('href')

    expect(href).toBeDefined()
    expect(await fetchText(href!)).toContain('next-dynamic-css-marker')
  })

  test('preloads and applies CSS for a Pages next/dynamic component', async ({ browser }) => {
    const $ = cheerio.load(await fetchText('/pages-next-dynamic-css'))
    expect($('#pages-dynamic-target').text()).toBe('pages-next-dynamic-marker')

    const stylesheetHrefs = $('link[rel="stylesheet"]')
      .toArray()
      .map((link) => $(link).attr('href')!)
    const stylesheets = await Promise.all(stylesheetHrefs.map(fetchText))
    const targetStylesheet = stylesheets.findIndex((css) => css.includes('pages-dynamic-target'))
    expect(targetStylesheet).not.toBe(-1)
    const preloadHrefs = $('link[rel="preload"][as="style"]')
      .toArray()
      .map((link) => $(link).attr('href'))
    expect(preloadHrefs).toContain(stylesheetHrefs[targetStylesheet])

    const scriptPreloadHrefs = $('link[rel="preload"][as="script"]')
      .toArray()
      .map((link) => $(link).attr('href')!)
    const preloadedScripts = await Promise.all(scriptPreloadHrefs.map(fetchText))
    const targetScript = preloadedScripts.findIndex((script) =>
      script.includes('pages-next-dynamic-marker')
    )
    expect(targetScript).not.toBe(-1)
    const scriptSources = $('script[src]')
      .toArray()
      .map((script) => $(script).attr('src'))
    expect(scriptSources).toContain(scriptPreloadHrefs[targetScript])

    await openPage(browser, next, '/pages-next-dynamic-css')
    const target = await elementByCss(browser, '#pages-dynamic-target')
    await expect(async () => {
      expect(await target.textContent()).toBe('pages-next-dynamic-marker')
      expect(await readColor(browser, '#pages-dynamic-target')).toBe('rgb(23, 45, 67)')
    }).toPass({ timeout: 3_000 })
  })

  test('activates a pattern import without colliding with its target', async ({ browser }) => {
    await openPage(browser, next, '/pattern')
    const initialManifests = await readActivationKeys(browser)

    await (await elementByCss(browser, '#load-pattern')).click()
    await expectText(browser, '#load-pattern', 'pattern a')
    const manifestsAfterA = await readActivationKeys(browser)
    expect(manifestsAfterA.filter((pathname) => !initialManifests.includes(pathname))).toHaveLength(
      1
    )

    await browser.evaluate(() => {
      location.hash = 'b'
      return null
    })
    await (await elementByCss(browser, '#load-pattern')).click()
    await expectText(browser, '#load-pattern', 'pattern b')
    const manifestsAfterB = await readActivationKeys(browser)
    expect(manifestsAfterB.filter((pathname) => !manifestsAfterA.includes(pathname))).toHaveLength(
      1
    )
  })

  test('compiles an import.meta.glob match only when its thunk is called', async ({ browser }) => {
    await openPage(browser, next, '/glob')
    await expectText(browser, '#load-glob', 'idle')
    expect(await assetsContaining('glob-marker-a-5e1d')).toHaveLength(0)
    expect(await assetsContaining('glob-marker-b-8f3c')).toHaveLength(0)

    await (await elementByCss(browser, '#load-glob')).click()
    await expectText(browser, '#load-glob', 'glob-marker-a-5e1d')
    expect(await assetsContaining('glob-marker-a-5e1d')).not.toHaveLength(0)
    expect(await assetsContaining('glob-marker-b-8f3c')).toHaveLength(0)
  })

  test('shares a proxy for repeated imports', async ({ browser }) => {
    await openPage(browser, next, '/duplicate')
    const initialManifests = await readActivationKeys(browser)

    await (await elementByCss(browser, '#load-first')).click()
    await expectText(browser, '#load-first', 'duplicate target')
    expect(await browser.locator('#load-second').first().textContent()).toBe('second idle')
    const manifestsAfterFirst = await readActivationKeys(browser)
    expect(
      manifestsAfterFirst.filter((pathname) => !initialManifests.includes(pathname))
    ).toHaveLength(1)

    await (await elementByCss(browser, '#load-second')).click()
    await expectText(browser, '#load-second', 'duplicate target')
    const manifestsAfterSecond = await readActivationKeys(browser)
    expect(
      manifestsAfterSecond.filter((pathname) => !manifestsAfterFirst.includes(pathname))
    ).toHaveLength(0)

    await (await elementByCss(browser, '#load-third')).click()
    await expectText(browser, '#load-third', 'duplicate target')
    const manifestsAfterThird = await readActivationKeys(browser)
    expect(
      manifestsAfterThird.filter((pathname) => !manifestsAfterSecond.includes(pathname))
    ).toHaveLength(0)
  })

  test('supports different requests from one origin resolving to the same target', async ({
    browser,
  }) => {
    await openPage(browser, next, '/proxy-identity')
    const initialManifests = await readActivationKeys(browser)

    await (await elementByCss(browser, '#load-extensionless')).click()
    await expectText(browser, '#load-extensionless', 'proxy identity target')
    const manifestsAfterFirst = await readActivationKeys(browser)
    expect(
      manifestsAfterFirst.filter((pathname) => !initialManifests.includes(pathname))
    ).toHaveLength(1)
    await (await elementByCss(browser, '#load-explicit-extension')).click()
    await expectText(browser, '#load-explicit-extension', 'proxy identity target')
    const manifestsAfterSecond = await readActivationKeys(browser)
    expect(
      manifestsAfterSecond.filter((pathname) => !manifestsAfterFirst.includes(pathname))
    ).toHaveLength(0)
  })

  test('waits for top-level await in an activated target', async ({ browser }) => {
    await openPage(browser, next, '/top-level-await')

    await expectText(browser, '#load-top-level-await', 'top-level await idle')
    await (await elementByCss(browser, '#load-top-level-await')).click()
    await expectText(browser, '#load-top-level-await', 'top-level await target')
  })

  test('supports direct dynamic CSS imports', async ({ browser }) => {
    const cssPath = path.join('app', 'direct.css')
    const originalCss = await readFile(cssPath)

    try {
      await openPage(browser, next, '/direct-css')
      await (await elementByCss(browser, '#load-direct-css')).click()
      await expectText(browser, '#direct-css-result', 'rgb(12, 34, 56)')
      expect(await assetsContaining('direct-css-marker-f6a1')).not.toHaveLength(0)

      await (await elementByCss(browser, '#load-direct-css-module')).click()
      await expect
        .poll(() => readColor(browser, '#direct-css-module-result'), { timeout: 3_000 })
        .toBe('rgb(70, 80, 90)')

      const timeOrigin = await readTimeOrigin(browser)
      await next.patchFile(cssPath, originalCss.replace('rgb(12, 34, 56)', 'rgb(65, 43, 21)'))
      await expect
        .poll(() => readColor(browser, '#direct-css-result'), { timeout: 3_000 })
        .toBe('rgb(65, 43, 21)')
      expect(await readTimeOrigin(browser)).toBe(timeOrigin)
    } finally {
      await next.patchFile(cssPath, originalCss)
    }
  })
})

test.describe(
  'Pages Router lazy dynamic imports',
  { skip: !isTurbopack && 'needs Turbopack' },
  () => {
    for (const { owner, modal, text } of [
      { owner: '_app', modal: 'app-modal', text: 'App modal' },
      { owner: 'the page', modal: 'page-modal', text: 'Page modal' },
    ]) {
      test.describe(`owned by ${owner}`, () => {
        const next = createNextApp({ source, setup: { files: fileRef('pages-global') } })
        test.beforeAll(() => next.start())
        test.afterAll(() => next.stop())

        test('activates the import on the first click', async ({ browser }) => {
          const lazyRequests: string[] = []
          await openPage(browser, next, '/', {
            recordLogs: true,
            beforePageLoad(page) {
              page.on('request', (request) => {
                const { pathname } = new URL(request.url())
                if (
                  pathname.startsWith('/_next/static/chunks/') &&
                  pathname.includes('lazy-compilation-')
                ) {
                  lazyRequests.push(pathname)
                }
              })
            },
          })
          const timeOrigin = await readTimeOrigin(browser)
          const outputIndex = (await next.get<string>('cliOutput')).length

          expect(lazyRequests).toHaveLength(0)
          await (await elementByCss(browser, `#open-${modal}`)).click()
          await expectText(browser, `#${modal}`, text)
          expect(lazyRequests.length).toBeGreaterThan(0)
          expect(await readTimeOrigin(browser)).toBe(timeOrigin)
          expect((await next.get<string>('cliOutput')).slice(outputIndex)).not.toMatch(
            /PageNotFoundError|route not found \/_app/
          )
          expect((await browserLogs(browser)).map(({ message }) => message).join('\n')).not.toMatch(
            /Lazily compiled dynamic import.*was not activated/
          )
        })
      })
    }
  }
)

import cheerio from 'cheerio'
import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Ported from test/production/app-dir/use-cache-cross-deployment-utils.ts

export function setupDurableCacheFixture(source: string) {
  return createNextApp({
    source,
    setup: {
      disableAutoSkewProtection: true,
      skipStart: true,
      env: { DURABLE_USE_CACHE_ENTRIES: '1' },
    },
  })
}

/** `next.getCliOutputFromHere()`. */
export async function cliOutputFromHere(next: NextApp) {
  const { length } = await next.get<string>('cliOutput')
  return async () => (await next.get<string>('cliOutput')).slice(length)
}

/** `elementById(id).text()`. */
export async function textOf(browser: Browser, id: string) {
  const element = browser.locator('#' + id).first()
  await element.waitFor({ timeout: 5_000 })
  return (await element.textContent())!
}

export async function render$(next: NextApp, pathname: string) {
  return cheerio.load(await (await fetch(next.url + pathname)).text())
}

interface ExecuteOptions {
  includeRuntimeEntrypoints?: boolean
  /** What the source sets on `next.env` around the call. */
  env?: Record<string, string>
  /** The variable that carries `id`, or `default` for none. */
  envKey?: 'NEXT_DEPLOYMENT_ID' | 'BUILD_ID' | 'default'
  /** Reads the page's data. The default opens the page in the browser. */
  readData?: ReadData
}

type ReadData = (pathname: string) => Promise<string>

export type Execution = Awaited<ReturnType<typeof execute>>

/** `execute(next, envKey, id)`. */
export async function execute(
  browser: Browser,
  next: NextApp,
  id: string,
  {
    includeRuntimeEntrypoints = false,
    env = {},
    envKey = 'NEXT_DEPLOYMENT_ID',
    readData = async (pathname) => {
      await openPage(browser, next, pathname)
      return textOf(browser, 'data')
    },
  }: ExecuteOptions = {}
) {
  /** Reads a page, then the last-read cache keys that `pattern` finds in the new output. */
  const readKeys = async (read: () => Promise<string>, pattern: RegExp) => {
    const logs = await cliOutputFromHere(next)
    const data = await read()
    const matches = [...(await logs()).matchAll(pattern)].map((match) => match[0])
    expect(matches.length, `cache reads matching ${pattern}`).toBeGreaterThan(0)
    return { data, matches }
  }

  await next.call('stop')
  await next.call('start', { env: envKey === 'default' ? env : { ...env, [envKey]: id } })

  const prerenderMatch = (await next.get<string>('cliOutput')).match(
    /^CustomCacheHandler::get .* \[\["_N_T_\/layout","_N_T_\/\(site\)\/layout","_N_T_\/\(site\)\/prerender\/layout","_N_T_\/\(site\)\/prerender\/page","_N_T_\/prerender"\]\]$/m
  )
  expect(prerenderMatch).not.toBeNull()
  const keyPrerender = prerenderMatch![0]
  const dataPrerender = await readData('/prerender')

  // Client references are only known during serialization, so they aren't part of the coarse
  // cache key; instead the coarse key holds a redirect entry and the real entry lives at a
  // "specific" key = coarse key + a hash suffix derived from the accessed client references'
  // resolved manifest values.
  const importUseClient = await readKeys(
    () => readData('/import-use-client'),
    /^CustomCacheHandler::get .* \[\["_N_T_\/layout","_N_T_\/import-use-client\/layout","_N_T_\/import-use-client\/page","_N_T_\/import-use-client"\]\]$/gm
  )

  let imageSrc!: string
  const importUseClientImage = await readKeys(async () => {
    await openPage(browser, next, '/import-use-client-image')
    const data = await textOf(browser, 'data')
    const image = browser.locator('#cached-image').first()
    await image.waitFor({ timeout: 5_000 })
    imageSrc = (await image.getAttribute('src'))!
    return data
  }, /^CustomCacheHandler::get .* \[\["_N_T_\/layout","_N_T_\/import-use-client-image\/layout","_N_T_\/import-use-client-image\/page","_N_T_\/import-use-client-image"\]\]$/gm)

  const importUseClientNested = await readKeys(
    () => readData('/import-use-client-nested'),
    /^CustomCacheHandler::get .* \[\["_N_T_\/layout","_N_T_\/import-use-client-nested\/layout","_N_T_\/import-use-client-nested\/page","_N_T_\/import-use-client-nested"\]\]$/gm
  )

  const route = await readKeys(
    async () => (await fetch(next.url + '/route')).text(),
    /^CustomCacheHandler::get .* \[\["_N_T_\/layout","_N_T_\/\(site\)\/layout","_N_T_\/\(site\)\/route","_N_T_\/\(site\)\/route\/route","_N_T_\/route"\]\]$/gm
  )

  const nested = await readKeys(
    () => readData('/nested'),
    /^CustomCacheHandler::get .* \[\["_N_T_\/layout","_N_T_\/nested\/layout","_N_T_\/nested\/page","_N_T_\/nested"\]\]$/gm
  )
  expect(nested.data).not.toBe('')

  const argumentUseCache = await readKeys(
    () => readData('/argument-use-cache'),
    /^CustomCacheHandler::get .* \[\["_N_T_\/layout","_N_T_\/argument-use-cache\/layout","_N_T_\/argument-use-cache\/page","_N_T_\/argument-use-cache"\]\]$/gm
  )
  expect(argumentUseCache.data).not.toBe('')

  const argumentUseClient = await readKeys(
    () => readData('/argument-use-client'),
    /^CustomCacheHandler::get .* \[\["_N_T_\/layout","_N_T_\/argument-use-client\/layout","_N_T_\/argument-use-client\/page","_N_T_\/argument-use-client"\]\]$/gm
  )
  expect(argumentUseClient.data).not.toBe('')

  const argumentUseServer = await readKeys(
    () => readData('/argument-use-server'),
    /^CustomCacheHandler::get .* \[\["_N_T_\/layout","_N_T_\/argument-use-server\/layout","_N_T_\/argument-use-server\/page","_N_T_\/argument-use-server"\]\]$/gm
  )
  expect(argumentUseServer.data).not.toBe('')

  const root = await readKeys(
    () => readData('/'),
    /^CustomCacheHandler::get .* \[\["_N_T_\/layout","_N_T_\/\(site\)\/layout","_N_T_\/\(site\)\/page","_N_T_\/","_N_T_\/index"\]\]$/gm
  )
  expect(root.data).not.toBe('')

  const runtimeValues: Record<string, string> = {}
  if (includeRuntimeEntrypoints) {
    const metadata = await render$(next, '/metadata')
    runtimeValues.metadata = metadata('title').text()
    runtimeValues.viewport = metadata('meta[name="theme-color"]').attr('content') ?? ''
    runtimeValues.route = route.data

    const parallel = await render$(next, '/parallel')
    runtimeValues.parallel = parallel('#parallel-data').text()

    // Interception requires a client-side navigation, not a document fetch.
    await openPage(browser, next, '/intercept')
    await browser.locator('#open-modal').click({ timeout: 5_000 })
    runtimeValues.intercept = await textOf(browser, 'intercept-data')

    await openPage(browser, next, '/cached-action')
    await browser.locator('#run-action').click({ timeout: 5_000 })
    await browser.locator('#action-data').waitFor({ timeout: 5_000 })
    await expect(async () => {
      runtimeValues.action = await textOf(browser, 'action-data')
      expect(runtimeValues.action).not.toBe('')
    }).toPass({ timeout: 3_000 })
  }

  const prerenderedRoutes: Record<string, { pathname: string; value: string }> = {}
  // Use the manifest only to discover concrete prerendered URLs; check
  // cache reuse through their observable HTTP responses below.
  const manifest = await next.call<{ routes: Record<string, unknown> }>(
    'readJSON',
    '.next/prerender-manifest.json'
  )
  for (const name of [
    'generator-layout',
    'generator-route',
    'generator-sitemap',
    'generator-image',
    'static-params',
  ]) {
    const routes = Object.keys(manifest.routes).filter(
      (pathname) => pathname.startsWith(`/${name}/`) && !pathname.includes('[')
    )
    expect(routes).toHaveLength(1)
    const pathname = routes[0]
    const response = await fetch(next.url + pathname)
    expect({ pathname, status: response.status }).toEqual({ pathname, status: 200 })
    const value =
      pathname.includes('generator-layout') || pathname.includes('static-params')
        ? (await render$(next, pathname))('p').text()
        : await response.text()
    prerenderedRoutes[name] = { pathname, value }
  }

  return {
    prerenderedRoutes,
    runtimeValues,
    keyRoot: root.matches[0],
    keyNested: nested.matches[0],
    keyArgumentUseCache: argumentUseCache.matches[0],
    keyArgumentUseClient: argumentUseClient.matches[0],
    keyArgumentUseServer: argumentUseServer.matches[0],
    keyPrerender,
    keyImportUseClient: importUseClient.matches.join('\n'),
    keyImportUseClientImage: importUseClientImage.matches.join('\n'),
    // The inner cache isn't read when the outer cache entry is reused.
    keyImportUseClientNested: importUseClientNested.matches[0],
    keyRoute: route.matches[0],
    dataRoot: root.data,
    dataNested: nested.data,
    dataArgumentUseCache: argumentUseCache.data,
    dataArgumentUseClient: argumentUseClient.data,
    dataArgumentUseServer: argumentUseServer.data,
    dataPrerender,
    dataImportUseClient: importUseClient.data,
    dataImportUseClientImage: importUseClientImage.data,
    dataImportUseClientNested: importUseClientNested.data,
    dataRoute: route.data,
    imageSrc,
  }
}

export async function seedDurableCache(browser: Browser, next: NextApp, readData?: ReadData) {
  await next.call('stop')
  await next.call('deleteFile', 'handler-remote-data.json')
  return execute(browser, next, 'dpl-id-1', { includeRuntimeEntrypoints: true, readData })
}

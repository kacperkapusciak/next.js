import { setTimeout } from 'node:timers/promises'
import type { Browser } from '@e2e-dev/web'
import { livePage } from './live-page.ts'
import type { NextApp } from './next-app.ts'

export type LivePage = ReturnType<typeof livePage>

export interface PageLog {
  source: string
  message: string
  args: unknown[]
}

const hydrationTimeout = 10_000
// A hydration error reaches the log up to about 20 ms after the page reports hydrated.
const logSettleTime = 100

export interface OpenOptions {
  waitUntil?: 'load' | 'domcontentloaded' | 'networkidle' | 'commit'
  waitHydration?: boolean
  /** Opens `pathname` on another server, such as a proxy in front of the app. */
  baseUrl?: string
  /** Runs on the blank page before the first request, for `createRouterAct`. */
  beforePageLoad?: (page: LivePage) => void | Promise<void>
  /** Records console messages for `browserLogs(browser)`. */
  recordLogs?: boolean
  pushErrorAsConsoleLog?: boolean
  extraHTTPHeaders?: Record<string, string>
  disableJavaScript?: boolean
  disableCache?: boolean
  cpuThrottleRate?: number
  ignoreHTTPSErrors?: boolean
  userAgent?: string
  locale?: string
  permissions?: string[]
}

const logs = new WeakMap<Browser, Array<PageLog | Promise<PageLog>>>()
const opened = new WeakSet<Browser>()

/** Sets up a blank page the way the old `browser.setup()` and `loadPage()` did. */
async function preparePage(browser: Browser, options: OpenOptions) {
  // The old helper closed the previous page, and its listeners and routes with it.
  if (opened.has(browser)) {
    const previous = await browser.tabs()
    await browser.newTab()
    for (const tab of previous) await tab.close()
  }
  await browser.goto('about:blank')

  const page = livePage()
  if (options.recordLogs || options.pushErrorAsConsoleLog) {
    const entries: Array<PageLog | Promise<PageLog>> = []
    logs.set(browser, entries)
    page.on('console', (message) => {
      entries.push(
        Promise.all(message.args().map((handle) => handle.jsonValue().catch(() => {}))).then(
          (args) => ({ source: message.type(), message: message.text(), args })
        )
      )
    })
    if (options.pushErrorAsConsoleLog) {
      page.on('pageerror', (error) => {
        entries.push({ source: 'error', message: error.message, args: [] })
      })
    }
  }
  if (options.extraHTTPHeaders) await page.setExtraHTTPHeaders(options.extraHTTPHeaders)
  if (options.permissions) await page.context().grantPermissions(options.permissions)

  // Context options in the old wrapper; e2e owns the context, so set them over CDP.
  const { disableJavaScript, disableCache, cpuThrottleRate, ignoreHTTPSErrors, userAgent, locale } =
    options
  if (
    disableJavaScript ||
    disableCache ||
    cpuThrottleRate ||
    ignoreHTTPSErrors ||
    userAgent ||
    locale
  ) {
    const session = await page.context().newCDPSession(page)
    if (disableJavaScript) {
      await session.send('Emulation.setScriptExecutionDisabled', { value: true })
    }
    if (disableCache) {
      await session.send('Network.enable')
      await session.send('Network.setCacheDisabled', { cacheDisabled: true })
    }
    if (cpuThrottleRate) {
      await session.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottleRate })
    }
    if (ignoreHTTPSErrors) {
      await session.send('Security.setIgnoreCertificateErrors', { ignore: true })
    }
    if (locale) await session.send('Emulation.setLocaleOverride', { locale })
    if (userAgent || locale) {
      await session.send('Emulation.setUserAgentOverride', {
        userAgent: userAgent ?? (await page.evaluate(() => navigator.userAgent)),
        ...(locale ? { acceptLanguage: locale } : {}),
      })
    }
  }
  await options.beforePageLoad?.(page)
}

/** `browser.log()`: every console message since the page opened. */
export async function browserLogs(
  browser: Browser
): Promise<Array<Pick<PageLog, 'source' | 'message'>>> {
  const entries = await browserLogsWithArgs(browser)
  return entries.map(({ source, message }) => ({ source, message }))
}

/** `browser.log({ includeArgs: true })`. */
export async function browserLogsWithArgs(browser: Browser): Promise<PageLog[]> {
  const entries = logs.get(browser)
  if (!entries) throw new Error('open the page with { recordLogs: true } to read its logs')
  return Promise.all(entries)
}

/** Opens a page of the app and waits for hydration, like `next.browser()`. */
export async function openPage(
  browser: Browser,
  next: Pick<NextApp, 'url'>,
  pathname: string,
  options: OpenOptions = {}
) {
  const { waitUntil = 'load', waitHydration = true, baseUrl, ...setup } = options
  if (Object.keys(setup).length > 0 || waitUntil === 'commit' || opened.has(browser)) {
    await preparePage(browser, setup)
  }
  opened.add(browser)

  const url = /^https?:/.test(pathname) ? pathname : (baseUrl ?? next.url) + pathname
  if (waitUntil === 'commit') await livePage().goto(url, { waitUntil })
  else await browser.goto(url, { waitUntil })
  if (!waitHydration || options.disableJavaScript) return

  // Like the old helper, carry on when the page never hydrates: some fixtures
  // throw on purpose, and their tests check what is on screen after that.
  const deadline = Date.now() + hydrationTimeout
  while (Date.now() < deadline) {
    const ready = await browser
      .evaluate(() => {
        const page = window as unknown as {
          next?: { version?: string }
          __NEXT_HYDRATED?: boolean
        }
        const isNextPage =
          document.documentElement.innerHTML.includes('__NEXT_DATA__') ||
          page.next?.version !== undefined
        return !isNextPage || page.__NEXT_HYDRATED === true
      })
      // The page can navigate while this runs.
      .catch(() => false)
    if (ready) {
      if (options.recordLogs || options.pushErrorAsConsoleLog) await setTimeout(logSettleTime)
      return
    }
    await setTimeout(50)
  }
}

/** `next.browserWithResponse()`: also returns the document's response. */
export async function openPageWithResponse(
  browser: Browser,
  next: Pick<NextApp, 'url'>,
  pathname: string,
  options: OpenOptions = {}
) {
  const url = new URL(pathname, next.url).href
  type LiveResponse = Awaited<ReturnType<LivePage['waitForResponse']>>
  let response!: Promise<LiveResponse>
  await openPage(browser, next, pathname, {
    ...options,
    async beforePageLoad(page) {
      await options.beforePageLoad?.(page)
      response = page.waitForResponse(url, { timeout: 30_000 })
    },
  })
  return response
}

import { createRequire } from 'node:module'
import type { Browser } from '@e2e-dev/web'
import type { NextInstance } from '../../test/lib/e2e-utils/index.ts'
import type { Playwright } from '../../test/lib/browsers/playwright.ts'
import { livePage } from './live-page.ts'
import { browserLogs, openPage, type OpenOptions } from './open.ts'
import type { NextApp } from './next-app.ts'

const { repo, requireFromRepo, requireThrough, setup } = createRequire(import.meta.url)(
  './repo-require.cjs'
)

type JestExpect = typeof import('expect').expect

// e2e's assertions keep their state under the same global symbol as Jest's, so
// Jest's state is only in place while one of its matchers loads or runs.
const slot = Symbol.for('$$jest-matchers-object')
const jestState = {
  customEqualityTesters: [],
  matchers: Object.create(null),
  state: {
    assertionCalls: 0,
    expectedAssertionsNumber: null,
    isExpectingAssertions: false,
    numPassingAsserts: 0,
    suppressedErrors: [],
  },
}

/** Runs repo helpers that call Jest's global `expect` themselves. */
export async function withJestState<T>(run: () => T | Promise<T>): Promise<T> {
  const previous = Object.getOwnPropertyDescriptor(globalThis, slot)
  Object.defineProperty(globalThis, slot, { value: jestState, configurable: true, writable: true })
  try {
    return await run()
  } finally {
    if (previous) Object.defineProperty(globalThis, slot, previous)
    else Reflect.deleteProperty(globalThis, slot)
  }
}

// Jest's own `expect`. The repo's overlay matchers register on it when they load.
const { jestExpect, utils, SnapshotState } = await withJestState(async () => {
  await setup()
  const { jestExpect } = requireThrough(
    'jest',
    '@jest/core',
    'jest-config',
    'jest-circus',
    '@jest/expect'
  )
  ;(globalThis as unknown as { expect: JestExpect }).expect = jestExpect
  return {
    jestExpect: jestExpect as JestExpect,
    utils: requireFromRepo(
      './test/lib/next-test-utils.ts'
    ) as typeof import('../../test/lib/next-test-utils.ts'),
    SnapshotState: requireFromRepo('jest-snapshot').SnapshotState,
  }
})

/** The few members of the old wrapper that the repo's overlay helpers read. */
export function overlayBrowser(browser: Browser): Playwright {
  const waitForElementByCss = (selector: string, timeout = 10_000) => {
    const found = livePage().waitForSelector(selector, { timeout, state: 'visible' })
    return Object.assign(found, {
      click: async () => (await found)!.click(),
      text: async () => (await found)!.innerText(),
    })
  }
  const adapter = {
    on: (event: 'request', listener: () => void) => void livePage().on(event, listener),
    off: (event: 'request', listener: () => void) => void livePage().off(event, listener),
    log: () => browserLogs(browser),
    close: () => browser.goto('about:blank'),
    eval: (fn: string | (() => unknown), ...args: unknown[]) =>
      livePage()
        .evaluate(fn as never, ...(args as []))
        // The old wrapper returned null when the page threw.
        .catch(() => null)
        .finally(() => livePage().waitForLoadState()),
    elementByCss: (selector: string) => waitForElementByCss(selector, 5_000),
    elementsByCss: (selector: string) => livePage().$$(selector),
    waitForElementByCss,
    hasElementByCss: (selector: string) => livePage().locator(selector).isVisible(),
    locator: (selector: string) => livePage().locator(selector),
    locateRedbox: () =>
      livePage().locator('nextjs-portal [aria-labelledby="nextjs__container_errors_label"]'),
    locateDevToolsIndicator: () =>
      livePage().locator('nextjs-portal [data-nextjs-dev-tools-button]:visible'),
    url: () => browser.url(),
  }
  return adapter as unknown as Playwright
}

/** The repo's overlay helpers, such as `getRedboxSource`, bound to `browser`. */
export function overlay(browser: Browser) {
  const target = overlayBrowser(browser)
  return {
    waitForRedbox: (options?: { waitInMs?: number }) => utils.waitForRedbox(target, options),
    waitForNoRedbox: (options?: { waitInMs?: number }) => utils.waitForNoRedbox(target, options),
    waitForNoErrorToast: (options?: { waitInMs?: number }) =>
      utils.waitForNoErrorToast(target, options),
    openRedbox: () => utils.openRedbox(target),
    hasErrorToast: () => utils.hasErrorToast(target),
    getToastErrorCount: () => utils.getToastErrorCount(target),
    getRedboxHeader: () => utils.getRedboxHeader(target),
    getRedboxTitle: () => utils.getRedboxTitle(target),
    getRedboxLabel: () => utils.getRedboxLabel(target),
    getRedboxDescription: () => utils.getRedboxDescription(target),
    getRedboxDescriptionWarning: () => utils.getRedboxDescriptionWarning(target),
    getRedboxEnvironmentLabel: () => utils.getRedboxEnvironmentLabel(target),
    getRedboxErrorLink: () => utils.getRedboxErrorLink(target),
    getRedboxSource: () => utils.getRedboxSource(target),
    getRedboxCallStack: () => utils.getRedboxCallStack(target),
    getRedboxComponentStack: () => utils.getRedboxComponentStack(target),
    getRedboxTotalErrorCount: () => utils.getRedboxTotalErrorCount(target),
  }
}

const matchSnapshot = (run: () => unknown) =>
  withJestState(async () => {
    jestExpect.setState({
      snapshotState: new SnapshotState('unused.snap', {
        updateSnapshot: 'none',
        expand: false,
        snapshotFormat: { escapeString: false, printBasicPrototype: false },
        prettierPath: null,
        rootDir: repo,
      }),
      currentTestName: 'inline',
      suppressedErrors: [],
    } as never)
    await run()
    // Jest collects snapshot mismatches here and fails the test when it ends.
    const [mismatch] = jestExpect.getState().suppressedErrors
    if (mismatch) throw mismatch
  })

type Matchers = Record<string, (...args: unknown[]) => unknown>
const matchers = (value: unknown) => jestExpect(value) as unknown as Matchers

/** `expect(value).toMatchInlineSnapshot(snapshot)`. Paste the source's snapshot as it is. */
export const expectInlineSnapshot = (value: unknown, snapshot: string) =>
  matchSnapshot(() => matchers(value).toMatchInlineSnapshot(snapshot))

interface RedboxOptions {
  /** Pass the app when the source does: it hides the project root. */
  next?: NextApp
  label?: boolean
}

const redboxTarget = (browser: Browser, next?: NextApp) =>
  next
    ? { browser: overlayBrowser(browser), next: next as unknown as NextInstance }
    : overlayBrowser(browser)

/** `expect(browser).toDisplayRedbox(snapshot)`. */
export const expectRedbox = (browser: Browser, snapshot: string, options: RedboxOptions = {}) =>
  matchSnapshot(() =>
    matchers(redboxTarget(browser, options.next)).toDisplayRedbox(snapshot, options)
  )

/** `expect(browser).toDisplayCollapsedRedbox(snapshot)`. */
export const expectCollapsedRedbox = (
  browser: Browser,
  snapshot: string,
  options: RedboxOptions = {}
) =>
  matchSnapshot(() =>
    matchers(redboxTarget(browser, options.next)).toDisplayCollapsedRedbox(snapshot, options)
  )

/**
 * Loads another of the repo's test helpers, such as
 * `test/lib/e2e-utils/instant-validation.ts`. Pass it `overlayBrowser(browser)`
 * where it takes the old wrapper.
 */
export const loadRepoHelper = <T>(file: string): Promise<T> =>
  withJestState(() => requireFromRepo(`./${file}`) as T)

const { createSandbox: createRepoSandbox } = await loadRepoHelper<
  typeof import('../../test/lib/development-sandbox.ts')
>('test/lib/development-sandbox.ts')

/** The repo's `createSandbox()`: `await using sandbox = await createSandbox(...)`. */
export function createSandbox(
  browser: Browser,
  next: NextApp,
  initialFiles?: Map<string, string | ((contents: string) => string)>,
  initialUrl?: string,
  options?: OpenOptions
) {
  const target = {
    stop: () => next.call('stop'),
    clean: () => next.call('clean'),
    start: () => next.call('start'),
    patchFile: next.patchFile,
    deleteFile: (...args: unknown[]) => next.call('deleteFile', ...args),
    renameFolder: (...args: unknown[]) => next.call('renameFolder', ...args),
    async browser(url: string) {
      await openPage(browser, next, url, options)
      return overlayBrowser(browser)
    },
  }
  return createRepoSandbox(target as unknown as NextInstance, initialFiles, initialUrl)
}

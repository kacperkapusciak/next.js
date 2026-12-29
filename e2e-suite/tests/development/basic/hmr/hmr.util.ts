import { test, type Browser } from '@e2e-dev/web'
import { createNextApp, type NextApp } from '../../../../support/next-app.ts'

export interface HmrOptions {
  source: string
  nextConfig: {
    basePath: string
    assetPrefix: string
    turbopack?: { chunkLoadingGlobal: string }
  }
}

export function createHmrApp({ source, nextConfig }: HmrOptions, setup = {}) {
  const next = createNextApp({ source, setup: { nextConfig, patchFileDelay: 500, ...setup } })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  return next
}

/** `getBrowserBodyText()` */
export const bodyText = (browser: Browser) =>
  browser.evaluate<string>('document.getElementsByTagName("body")[0].innerText')

export const cliOutput = (next: NextApp) => next.get<string>('cliOutput')

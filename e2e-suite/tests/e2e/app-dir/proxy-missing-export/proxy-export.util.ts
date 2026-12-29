import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { readText } from '../browser-steps.util.ts'

// Ports the source folder's `test-utils.ts`.

const errorMessage = `This function is what Next.js runs for every request handled by this proxy (previously called middleware).

Why this happens:
- You are migrating from \`middleware\` to \`proxy\`, but haven't updated the exported function.
- The file exists but doesn't export a function.
- The export is not a function (e.g., an object or constant).
- There's a syntax error preventing the export from being recognized.

To fix it:
- Ensure this file has either a default or "proxy" function export.

Learn more: https://nextjs.org/docs/messages/middleware-to-proxy`

const proxyFiles = (fixture: string) => ({
  app: fileRef('app'),
  'next.config.js': fileRef('next.config.js'),
  'proxy.ts': fileRef(`proxies/${fixture}.ts`),
})

function describeProxyExport(fixture: string, defineTests: () => void) {
  test.describe('proxy-missing-export', () => {
    test.describe(`${fixture} export`, () => {
      defineTests()
    })
  })
}

export function testValidProxyExport(source: string, fixture: string) {
  describeProxyExport(fixture, () => {
    const next = createNextApp({ source, setup: { files: proxyFiles(fixture) } })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render with a valid proxy export', async ({ browser }) => {
      await openPage(browser, next, '/')
      expect(await readText(browser, 'p')).toBe('hello world')
    })
  })
}

export function testInvalidProxyExport(source: string, fixture: string) {
  describeProxyExport(fixture, () => {
    const next = createNextApp({
      source,
      setup: { files: proxyFiles(fixture), skipStart: true },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should error with an invalid proxy export', async ({ browser }) => {
      if (isNextDev) {
        // Turbopack can fail during compilation before a server is ready.
        await next.call('start').catch(() => {})
        await openPage(browser, next, '/').catch(() => {})
      } else {
        const error = await next.call('start').then(
          () => undefined,
          (reason: Error) => reason
        )
        expect(error).toBeDefined()
      }

      const cliOutput = await next.get<string>('cliOutput')

      if (isTurbopack && !isNextDev) {
        expect(cliOutput).toContain(`./proxy.ts
Error: Proxy is missing expected function export name
${errorMessage}`)
      } else {
        expect(cliOutput)
          .toContain(`The file "./proxy.ts" must export a function, either as a default export or as a named "proxy" export.
${errorMessage}`)
      }
    })
  })
}

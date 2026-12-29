// Ported from test/development/server-side-dev-errors/server-side-dev-errors.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectRedbox, overlay } from '../../../support/overlay.ts'

test.describe('server-side dev errors', () => {
  const next = createNextApp({
    source: 'test/development/server-side-dev-errors/server-side-dev-errors.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const cliOutput = () => next.get<string>('cliOutput')

  function stripInternalHandler(output: string) {
    return output
      .replace(/Creating turbopack project \{[\s\S]*?\}\s*/g, '')
      .replace(/WARNING: The git repository is dirty[^\n]*\n?/g, '')
      .replace(/.*at async handler .*next-route-loader.*/g, '')
      .replace(/.*at async handleResponse.*/g, '')
      .replace(/.*at async doRender \(.*/g, '')
      .split(/\n/)
      .filter((item) => {
        const trimmed = item.trim()
        if (!trimmed) return false
        // Drop bootstrap/startup banner lines that may appear after
        // `next.cliOutput` was sliced. The Experiments banner is logged
        // asynchronously after the dev server reports ready (see
        // `logExperimentalInfo` in `start-server.ts`), so it can race
        // with the test capturing `cliOutputIdx`.
        if (trimmed.startsWith('- ')) return false
        if (/^[✓⚠△] /.test(trimmed)) return false
        // Individual entries under the `- Experiments` header are indented and
        // use status glyphs (✓ enabled, ⨯ disabled, · value), e.g.
        // `  ⨯ exampleFlag (disabled by ...)`. Only these banner entries
        // are indented; real dev errors start at column 0 (`⨯ ReferenceError:
        // ...`), so key off the leading indentation to avoid dropping them.
        if (/^\s+[✓⚠△⨯·] /.test(item)) return false
        // Drop compiling indicator lines (e.g. "○ Compiling /gsp ...").
        if (trimmed.startsWith('○ ')) return false
        return true
      })
      .join('\n')
  }

  test('should show server-side error for gsp page correctly', async ({ browser }) => {
    const content = await next.call<string>('readFile', 'pages/gsp.js')

    try {
      const cliOutputIdx = (await cliOutput()).length
      await next.patchFile('pages/gsp.js', content.replace('return {', 'missingVar;return {'))
      await openPage(browser, next, '/gsp')

      await expect
        .poll(async () => (await cliOutput()).slice(cliOutputIdx), { timeout: 3_000 })
        .toContain('ReferenceError: missingVar is not defined')

      const stderrOutput = stripInternalHandler(
        stripAnsi((await cliOutput()).slice(cliOutputIdx)).trim()
      )

      expect(
        stderrOutput.startsWith(
          '⨯ ReferenceError: missingVar is not defined\n    at getStaticProps'
        ),
        stderrOutput
      ).toBe(true)
      expect(stderrOutput).toContain('gsp.js:6:3')
      expect(stderrOutput).toContain(
        '  5 | export async function getStaticProps() {\n' +
          '> 6 |   missingVar;return {\n' +
          '    |   ^'
      )

      await expectRedbox(
        browser,
        `
       {
         "description": "missingVar is not defined",
         "environmentLabel": null,
         "label": "Runtime ReferenceError",
         "source": "pages/gsp.js (6:3) @ getStaticProps
       > 6 |   missingVar;return {
           |   ^",
         "stack": [
           "getStaticProps pages/gsp.js (6:3)",
         ],
       }
      `
      )

      await next.patchFile('pages/gsp.js', content)
      await overlay(browser).waitForNoRedbox()
    } finally {
      await next.patchFile('pages/gsp.js', content)
    }
  })

  test('should show server-side error for gssp page correctly', async ({ browser }) => {
    const content = await next.call<string>('readFile', 'pages/gssp.js')

    try {
      const cliOutputIdx = (await cliOutput()).length
      await next.patchFile('pages/gssp.js', content.replace('return {', 'missingVar;return {'))
      await openPage(browser, next, '/gssp')

      await expect
        .poll(async () => (await cliOutput()).slice(cliOutputIdx), { timeout: 3_000 })
        .toContain('ReferenceError: missingVar is not defined')

      const stderrOutput = stripInternalHandler(
        stripAnsi((await cliOutput()).slice(cliOutputIdx)).trim()
      )
      expect(
        stderrOutput.startsWith(
          '⨯ ReferenceError: missingVar is not defined\n    at getServerSideProps'
        ),
        stderrOutput
      ).toBe(true)
      expect(stderrOutput).toContain('gssp.js:6:3')
      expect(stderrOutput).toContain(
        '  5 | export async function getServerSideProps() {\n' +
          '> 6 |   missingVar;return {\n' +
          '    |   ^'
      )

      await expectRedbox(
        browser,
        `
       {
         "description": "missingVar is not defined",
         "environmentLabel": null,
         "label": "Runtime ReferenceError",
         "source": "pages/gssp.js (6:3) @ getServerSideProps
       > 6 |   missingVar;return {
           |   ^",
         "stack": [
           "getServerSideProps pages/gssp.js (6:3)",
         ],
       }
      `
      )

      await next.patchFile('pages/gssp.js', content)
      await overlay(browser).waitForNoRedbox()
    } finally {
      await next.patchFile('pages/gssp.js', content)
    }
  })

  test('should show server-side error for dynamic gssp page correctly', async ({ browser }) => {
    const content = await next.call<string>('readFile', 'pages/blog/[slug].js')

    try {
      const cliOutputIdx = (await cliOutput()).length
      await next.patchFile(
        'pages/blog/[slug].js',
        content.replace('return {', 'missingVar;return {')
      )
      await openPage(browser, next, '/blog/first')

      await expect
        .poll(async () => (await cliOutput()).slice(cliOutputIdx), { timeout: 3_000 })
        .toContain('ReferenceError: missingVar is not defined')

      const stderrOutput = stripInternalHandler(
        stripAnsi((await cliOutput()).slice(cliOutputIdx)).trim()
      )
      expect(
        stderrOutput.startsWith(
          '⨯ ReferenceError: missingVar is not defined\n    at getServerSideProps'
        ),
        stderrOutput
      ).toBe(true)
      expect(stderrOutput).toContain('[slug].js:6:3')
      expect(stderrOutput).toContain(
        '  5 | export async function getServerSideProps() {\n' +
          '> 6 |   missingVar;return {\n' +
          '    |   ^'
      )

      await expectRedbox(
        browser,
        `
       {
         "description": "missingVar is not defined",
         "environmentLabel": null,
         "label": "Runtime ReferenceError",
         "source": "pages/blog/[slug].js (6:3) @ getServerSideProps
       > 6 |   missingVar;return {
           |   ^",
         "stack": [
           "getServerSideProps pages/blog/[slug].js (6:3)",
         ],
       }
      `
      )

      await next.patchFile('pages/blog/[slug].js', content)
    } finally {
      await next.patchFile('pages/blog/[slug].js', content)
    }
  })

  test('should show server-side error for api route correctly', async ({ browser }) => {
    const content = await next.call<string>('readFile', 'pages/api/hello.js')

    try {
      const cliOutputIdx = (await cliOutput()).length
      await next.patchFile(
        'pages/api/hello.js',
        content.replace('res.status', 'missingVar;res.status')
      )
      await openPage(browser, next, '/api/hello')

      await expect
        .poll(async () => (await cliOutput()).slice(cliOutputIdx), { timeout: 3_000 })
        .toContain('ReferenceError: missingVar is not defined')

      const stderrOutput = stripAnsi((await cliOutput()).slice(cliOutputIdx)).trim()
      if (isTurbopack) {
        expect(
          stderrOutput.startsWith('⨯ ReferenceError: missingVar is not defined\n    at handler'),
          stderrOutput
        ).toBe(true)
        expect(stderrOutput).toContain('hello.js:2:3')
        expect(stderrOutput).toContain(
          '  1 | export default function handler(req, res) {\n' +
            "> 2 |   missingVar;res.status(200).json({ hello: 'world' })\n" +
            '    |   ^'
        )
      } else {
        expect(
          stderrOutput.startsWith('⨯ ReferenceError: missingVar is not defined\n    at handler'),
          stderrOutput
        ).toBe(true)
        expect(stderrOutput).toContain('hello.js:2:3')
        // TODO(veil): Why not ignore-listed?
        expect(stderrOutput).toContain('\n    at ')
        expect(stderrOutput).toContain(
          '  1 | export default function handler(req, res) {\n' +
            "> 2 |   missingVar;res.status(200).json({ hello: 'world' })\n" +
            '    |   ^'
        )
      }

      await expectRedbox(
        browser,
        `
       {
         "description": "missingVar is not defined",
         "environmentLabel": null,
         "label": "Runtime ReferenceError",
         "source": "pages/api/hello.js (2:3) @ handler
       > 2 |   missingVar;res.status(200).json({ hello: 'world' })
           |   ^",
         "stack": [
           "handler pages/api/hello.js (2:3)",
         ],
       }
      `
      )

      await next.patchFile('pages/api/hello.js', content)

      // The source's 3 s retry never gets a second try after this 5 s wait.
      await browser.reload()
      await overlay(browser).waitForNoRedbox()
    } finally {
      await next.patchFile('pages/api/hello.js', content)
    }
  })

  test('should show server-side error for dynamic api route correctly', async ({ browser }) => {
    const content = await next.call<string>('readFile', 'pages/api/blog/[slug].js')

    try {
      const cliOutputIdx = (await cliOutput()).length
      await next.patchFile(
        'pages/api/blog/[slug].js',
        content.replace('res.status', 'missingVar;res.status')
      )
      await openPage(browser, next, '/api/blog/first')

      await expect
        .poll(async () => (await cliOutput()).slice(cliOutputIdx), { timeout: 3_000 })
        .toContain('ReferenceError: missingVar is not defined')

      const stderrOutput = stripAnsi((await cliOutput()).slice(cliOutputIdx)).trim()
      if (isTurbopack) {
        expect(
          stderrOutput.startsWith('⨯ ReferenceError: missingVar is not defined\n    at handler'),
          stderrOutput
        ).toBe(true)
        expect(stderrOutput).toContain('[slug].js:2:3')
        expect(stderrOutput).toContain(
          '  1 | export default function handler(req, res) {\n' +
            '> 2 |   missingVar;res.status(200).json({ slug: req.query.slug })\n' +
            '    |   ^'
        )
      } else {
        expect(
          stderrOutput.startsWith('⨯ ReferenceError: missingVar is not defined\n    at handler'),
          stderrOutput
        ).toBe(true)
        expect(stderrOutput).toContain('[slug].js:2:3')
        // TODO(veil): Why not ignore-listed?
        expect(stderrOutput).toContain('\n    at')
        expect(stderrOutput).toContain(
          '  1 | export default function handler(req, res) {\n' +
            '> 2 |   missingVar;res.status(200).json({ slug: req.query.slug })\n' +
            '    |   ^'
        )
      }

      await expectRedbox(
        browser,
        `
       {
         "description": "missingVar is not defined",
         "environmentLabel": null,
         "label": "Runtime ReferenceError",
         "source": "pages/api/blog/[slug].js (2:3) @ handler
       > 2 |   missingVar;res.status(200).json({ slug: req.query.slug })
           |   ^",
         "stack": [
           "handler pages/api/blog/[slug].js (2:3)",
         ],
       }
      `
      )

      await next.patchFile('pages/api/blog/[slug].js', content)

      // The source's 3 s retry never gets a second try after this 5 s wait.
      await browser.reload()
      await overlay(browser).waitForNoRedbox()
    } finally {
      await next.patchFile('pages/api/blog/[slug].js', content)
    }
  })

  test('should show server-side error for uncaught rejection correctly', async ({ browser }) => {
    const cliOutputIdx = (await cliOutput()).length
    await openPage(browser, next, '/uncaught-rejection')

    await expect
      .poll(async () => (await cliOutput()).slice(cliOutputIdx), { timeout: 3_000 })
      .toContain('Error: catch this rejection')

    const stderrOutput = stripAnsi((await cliOutput()).slice(cliOutputIdx))
      .replace('⚠ Fast Refresh had to perform a full reload due to a Runtime ReferenceError.', '')
      .trim()

    // FIXME(veil): error repeated
    expect(stderrOutput).toContain('Error: catch this rejection')
    expect(stderrOutput).toContain('uncaught-rejection.js:7:20')
    if (isTurbopack) {
      expect(stderrOutput).toContain('at Timeout._onTimeout')
    } else {
      expect(stderrOutput).toContain('at Timeout.eval [as _onTimeout]')
    }
    expect(stderrOutput).toContain(
      '   5 | export async function getServerSideProps() {\n' +
        '   6 |   setTimeout(() => {\n' +
        ">  7 |     Promise.reject(new Error('catch this rejection'))"
    )
    expect(stderrOutput).toContain('⨯ unhandledRejection: Error: catch this rejection')
  })

  test('should show server-side error for uncaught empty rejection correctly', async ({
    browser,
  }) => {
    const cliOutputIdx = (await cliOutput()).length
    await openPage(browser, next, '/uncaught-empty-rejection')

    await expect
      .poll(async () => (await cliOutput()).slice(cliOutputIdx), { timeout: 3_000 })
      .toContain('Error:')

    const stderrOutput = stripAnsi((await cliOutput()).slice(cliOutputIdx))
      .replace('⚠ Fast Refresh had to perform a full reload due to a Runtime ReferenceError.', '')
      .trim()

    // FIXME(veil): error repeated
    expect(stderrOutput).toContain('uncaught-empty-rejection.js:7:20')
    if (isTurbopack) {
      expect(stderrOutput).toContain('at Timeout._onTimeout')
    } else {
      expect(stderrOutput).toContain('at Timeout.eval [as _onTimeout]')
    }
    expect(stderrOutput).toContain(
      '   5 | export async function getServerSideProps() {\n' +
        '   6 |   setTimeout(() => {\n' +
        '>  7 |     Promise.reject(new Error())'
    )
    expect(stderrOutput).toContain('⨯ unhandledRejection: Error:')
  })

  test('should show server-side error for uncaught exception correctly', async ({ browser }) => {
    const cliOutputIdx = (await cliOutput()).length
    await openPage(browser, next, '/uncaught-exception')

    await expect
      .poll(async () => (await cliOutput()).slice(cliOutputIdx), { timeout: 3_000 })
      .toContain('Error:')

    const stderrOutput = stripAnsi((await cliOutput()).slice(cliOutputIdx))
      .replace('⚠ Fast Refresh had to perform a full reload due to a Runtime ReferenceError.', '')
      .trim()

    // FIXME(veil): error repeated
    expect(stderrOutput).toContain('Error: catch this exception')
    expect(stderrOutput).toContain('uncaught-exception.js:7:11')
    if (isTurbopack) {
      expect(stderrOutput).toContain('at Timeout._onTimeout')
    } else {
      expect(stderrOutput).toContain('at Timeout.eval [as _onTimeout]')
    }
    expect(stderrOutput).toContain(
      '   5 | export async function getServerSideProps() {\n' +
        '   6 |   setTimeout(() => {\n' +
        ">  7 |     throw new Error('catch this exception')"
    )
    expect(stderrOutput).toContain('⨯ uncaughtException: Error: catch this exception')
  })

  test('should show server-side error for uncaught empty exception correctly', async ({
    browser,
  }) => {
    const cliOutputIdx = (await cliOutput()).length
    await openPage(browser, next, '/uncaught-empty-exception')

    await expect
      .poll(async () => (await cliOutput()).slice(cliOutputIdx), { timeout: 3_000 })
      .toContain('Error:')

    const stderrOutput = stripAnsi((await cliOutput()).slice(cliOutputIdx))
      .replace('⚠ Fast Refresh had to perform a full reload due to a Runtime ReferenceError.', '')
      .trim()

    // FIXME(veil): error repeated
    expect(stderrOutput).toContain('uncaught-empty-exception.js:7:11')
    if (isTurbopack) {
      expect(stderrOutput).toContain('at Timeout._onTimeout')
    } else {
      expect(stderrOutput).toContain('at Timeout.eval [as _onTimeout]')
    }
    expect(stderrOutput).toContain(
      '   5 | export async function getServerSideProps() {\n' +
        '   6 |   setTimeout(() => {\n' +
        '>  7 |     throw new Error()'
    )
    expect(stderrOutput).toContain('⨯ uncaughtException: Error:')
  })
})

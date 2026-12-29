// Ported from test/development/app-dir/dev-validation-worker-source-maps/dev-validation-worker-source-maps.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  expectCollapsedRedbox,
  expectInlineSnapshot,
  expectRedbox,
  loadRepoHelper,
  overlay,
} from '../../../../support/overlay.ts'

const { getDevCliValidationOutput, normalizeValidationUrl, parseValidationMessages } =
  await loadRepoHelper<typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')>(
    'test/lib/e2e-utils/instant-validation.ts'
  )

// An edit can refresh the route more than once, so it can be followed by more
// than one validation, and the earlier ones may still render the module from
// before the edit. Read the output of the latest validation of `url` instead of
// the first one, once it has finished. Call this after the redbox shows the
// edit, so that the validation that reported it has already started.
async function getLatestDevCliValidationOutput(
  url: string,
  getOutput: () => { stdout: string; stderr: string }
): Promise<string> {
  const targetUrl = normalizeValidationUrl(url)
  let output = ''
  await expect(async () => {
    const { stdout, stderr } = getOutput()
    const events = parseValidationMessages(stdout).filter(
      (event) => normalizeValidationUrl(event.url) === targetUrl
    )
    const start = events.findLast((event) => event.type === 'validation_start')
    if (start === undefined) {
      throw new Error(`Could not find a validation of '${targetUrl}'`)
    }
    if (
      !events.some(
        (event) => event.type === 'validation_end' && event.requestId === start.requestId
      )
    ) {
      throw new Error(`The latest validation of '${targetUrl}' has not ended`)
    }

    // Pick the latest error before checking for a complete frame. Otherwise a
    // partial write could fall back to a previous validation of the same URL.
    const error = stderr
      .split(/^(?=(?:Error|Warning): )/m)
      .findLast((entry) => entry.startsWith(`Error: Route "${targetUrl}":`))
    if (!error) {
      throw new Error(`No validation error logged for '${targetUrl}'`)
    }

    // Both edited modules have three lines of context below the caret. Wait
    // for the last newline and leave any subsequent stderr out of the snapshot.
    const frameEnd = /^ +\| +\^\r?\n(?: +\d+ \|.*\r?\n){3}/m.exec(error)
    if (!frameEnd) {
      throw new Error(`Incomplete validation frame for '${targetUrl}'`)
    }
    output = error.slice(0, frameEnd.index + frameEnd[0].length).trimEnd()
  }).toPass({ timeout: 3000 })
  return output
}

// Validation errors are logged with source-mapped frames, and the routes below
// cover the cases that differ in where that source map comes from. Node.js
// caches source maps per isolate, so a validation pass running on a worker
// thread resolves a frame only if that thread holds the script it names. A
// chunk loaded from disk has its map beside it, but a module the server updated
// in place runs as a script of its own with the map inline, which exists only
// in the thread that evaluated it. The worker therefore applies the same
// updates the dev server does; the routes that edit a file while the server
// runs are what covers that. Under Webpack there is no worker and validation
// runs in process, so the two bundlers reach the same frames by different
// means.
//
// Each route owns its copy of the module it edits, because a module shared
// between routes lands in whichever chunk the first compiled route put it in,
// which would make these snapshots depend on the order the routes run in.
test.describe('dev-validation-worker-source-maps', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/dev-validation-worker-source-maps/dev-validation-worker-source-maps.test.ts',
    setup: { env: { NEXT_TEST_LOG_VALIDATION: '1' } },
  })
  test.beforeAll(async () => {
    await next.start()
    await next.call('on', 'stdout', onStdout)
    await next.call('on', 'stderr', onStderr)
  })
  test.afterAll(async () => {
    await next.call('off', 'stdout', onStdout)
    await next.call('off', 'stderr', onStderr)
    await next.stop()
  })

  // Keep the streams separate: stderr can arrive after validation_end or
  // between two chunks of a validation marker on stdout.
  const logs = { stdout: '', stderr: '' }
  function onStdout(message: unknown) {
    logs.stdout += message
  }
  function onStderr(message: unknown) {
    logs.stderr += message
  }

  async function captureValidationOutput() {
    // The streams cross a process: this reply comes after everything sent so far.
    await next.get('cliOutput')
    const stdoutStart = logs.stdout.length
    const stderrStart = logs.stderr.length
    return () => ({
      stdout: logs.stdout.slice(stdoutStart),
      stderr: logs.stderr.slice(stderrStart),
    })
  }

  test('symbolicates a cookie read in a statically imported module', async ({ browser }) => {
    await openPage(browser, next, '/static')

    // The module stays in the route's own chunk, so its map is in the cache of
    // whichever thread validates the route.
    await expectInlineSnapshot(
      await getDevCliValidationOutput(await browser.url(), () => next.cliOutput),
      `
     "Error: Route "/static": Next.js encountered runtime data during prerendering.

     \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

     Ways to fix this:
       - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
       - [block] Set \`export const instant = false\` to allow a blocking route

     Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
         at readCookie (app/static/read-cookie.ts:4:30)
         at StaticPage (app/static/page.tsx:4:41)
       2 |
       3 | export async function readCookie(): Promise<string> {
     > 4 |   const store = await cookies()
         |                              ^
       5 |   return store.get('probe')?.value ?? 'none'
       6 | }
       7 |"
    `
    )
  })

  test('symbolicates a frame in a module updated while the server runs', async ({ browser }) => {
    // Load the route first so its chunk is evaluated, then edit it. The update
    // gives the module a source URL of its own, which is a different input to
    // source map resolution than the chunk path a freshly loaded module has.
    // The edit refreshes the route on its own, so the frames below come from
    // the render that follows it.
    await openPage(browser, next, '/updated')

    // That first load is validated as well, and passes. Wait for it to finish
    // and mark the output, so what is read below is what the edit produced.
    await getDevCliValidationOutput(await browser.url(), () => next.cliOutput)
    const getFirstEditOutput = await captureValidationOutput()

    await next.patchFile('app/updated/page.tsx', (content) =>
      content!.replace('// await new Promise', 'await new Promise')
    )

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered uncached data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/updated/page.tsx (5:9) @ UpdatedPage
     > 5 |   await new Promise((resolve) => setTimeout(resolve, 0))
         |         ^",
       "stack": [
         "UpdatedPage app/updated/page.tsx (5:9)",
       ],
     }
    `
    )

    const output = await getLatestDevCliValidationOutput(await browser.url(), getFirstEditOutput)

    await expectInlineSnapshot(
      output,
      `
     "Error: Route "/updated": Next.js encountered uncached data during prerendering.

     \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

     Ways to fix this:
       - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
       - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
       - [block] Set \`export const instant = false\` to allow a blocking route

     Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
         at UpdatedPage (app/updated/page.tsx:5:9)
       3 |   // module is updated in place after the route has already been loaded.
       4 |
     > 5 |   await new Promise((resolve) => setTimeout(resolve, 0))
         |         ^
       6 |
       7 |   return <p>updated</p>
       8 | }"
    `
    )

    // Edit the same module again, moving the access two lines down. The line
    // below is what the thread that validates would report from the update it
    // last applied, so a thread left behind on the first edit reports 5 again.
    // The redbox from the first edit is still open while the update lands, so
    // wait for it to show the new frame before snapshotting it. A snapshot
    // inside `retry()` would record each stale attempt as a failed snapshot.
    const getSecondEditOutput = await captureValidationOutput()

    await next.patchFile('app/updated/page.tsx', (content) =>
      content!.replace(
        'export default async function UpdatedPage() {',
        'export default async function UpdatedPage() {\n  // A second edit,\n  // moving the access down.'
      )
    )

    await expect
      .poll(() => overlay(browser).getRedboxSource(), { timeout: 3000 })
      .toContain('app/updated/page.tsx (7:9)')

    await expectRedbox(
      browser,
      `
     {
       "description": "Next.js encountered uncached data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/updated/page.tsx (7:9) @ UpdatedPage
     >  7 |   await new Promise((resolve) => setTimeout(resolve, 0))
          |         ^",
       "stack": [
         "UpdatedPage app/updated/page.tsx (7:9)",
       ],
     }
    `
    )

    await expectInlineSnapshot(
      await getLatestDevCliValidationOutput(await browser.url(), getSecondEditOutput),
      `
     "Error: Route "/updated": Next.js encountered uncached data during prerendering.

     \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

     Ways to fix this:
       - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
       - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
       - [block] Set \`export const instant = false\` to allow a blocking route

     Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
         at UpdatedPage (app/updated/page.tsx:7:9)
        5 |   // module is updated in place after the route has already been loaded.
        6 |
     >  7 |   await new Promise((resolve) => setTimeout(resolve, 0))
          |         ^
        8 |
        9 |   return <p>updated</p>
       10 | }"
    `
    )
  })

  test('symbolicates a frame in an imported module updated while the server runs', async ({
    browser,
  }) => {
    await openPage(browser, next, '/shared')

    await getDevCliValidationOutput(await browser.url(), () => next.cliOutput)
    const getEditOutput = await captureValidationOutput()

    // The update lands in a module the page imports rather than in the page
    // itself, so the reported frames span both: the access in the imported
    // module, and the page that called it.
    await next.patchFile('app/shared/read-value.ts', (content) =>
      content!
        .replace('// import { connection }', 'import { connection }')
        .replace('// await connection()', 'await connection()')
    )

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "Next.js encountered uncached data during prerendering.",
       "environmentLabel": "Server",
       "label": "Blocking Route",
       "source": "app/shared/read-value.ts (7:19) @ readValue
     >  7 |   await connection()
          |                   ^",
       "stack": [
         "readValue app/shared/read-value.ts (7:19)",
         "SharedPage app/shared/page.tsx (4:29)",
       ],
     }
    `
    )

    await expectInlineSnapshot(
      await getLatestDevCliValidationOutput(await browser.url(), getEditOutput),
      `
     "Error: Route "/shared": Next.js encountered uncached data during prerendering.

     \`fetch(...)\` or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

     Ways to fix this:
       - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
       - [cache] Cache the data access with \`"use cache"\` (does not apply to \`connection()\`)
       - [block] Set \`export const instant = false\` to allow a blocking route

     Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
         at readValue (app/shared/read-value.ts:7:19)
         at SharedPage (app/shared/page.tsx:4:29)
        5 |   // server runs, so the update lands in a module the page imports.
        6 |
     >  7 |   await connection()
          |                   ^
        8 |
        9 |   return 'shared'
       10 | }"
    `
    )
  })

  test("symbolicates a route that another route's update did not touch", async ({ browser }) => {
    // Validate the neighbour first, so the thread that validates holds its
    // module state, then update it. The route asserted below shares that
    // thread, and reports the same frames as it did before the update.
    await openPage(browser, next, '/neighbor')
    await getDevCliValidationOutput(await browser.url(), () => next.cliOutput)

    await next.patchFile('app/neighbor/page.tsx', (content) =>
      content!.replace('<p>neighbor</p>', '<p>neighbor edited</p>')
    )

    await expect(browser.locator('p').first()).toHaveText('neighbor edited', { timeout: 3000 })

    const outputIndex = (await next.get<string>('cliOutput')).length
    await openPage(browser, next, '/static')

    await expectInlineSnapshot(
      await getDevCliValidationOutput(await browser.url(), () => next.cliOutput.slice(outputIndex)),
      `
     "Error: Route "/static": Next.js encountered runtime data during prerendering.

     \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

     Ways to fix this:
       - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
       - [block] Set \`export const instant = false\` to allow a blocking route

     Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
         at readCookie (app/static/read-cookie.ts:4:30)
         at StaticPage (app/static/page.tsx:4:41)
       2 |
       3 | export async function readCookie(): Promise<string> {
     > 4 |   const store = await cookies()
         |                              ^
       5 |   return store.get('probe')?.value ?? 'none'
       6 | }
       7 |"
    `
    )
  })

  test('symbolicates a cookie read in a dynamically imported module', async ({ browser }) => {
    await openPage(browser, next, '/dynamic')
    const output = await getDevCliValidationOutput(await browser.url(), () => next.cliOutput)

    // A module in a chunk of its own is the case a worker thread cannot resolve
    // from Node.js' cache: under Turbopack the worker falls back to the emitted
    // `.map`, and under Webpack validation runs in process, where the module
    // was evaluated and its map is cached.
    await expectInlineSnapshot(
      output,
      `
     "Error: Route "/dynamic": Next.js encountered runtime data during prerendering.

     \`cookies()\`, \`headers()\`, \`params\`, or \`searchParams\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

     Ways to fix this:
       - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
       - [block] Set \`export const instant = false\` to allow a blocking route

     Learn more: https://nextjs.org/docs/messages/blocking-prerender-runtime
         at readCookie (app/dynamic/read-cookie.ts:4:30)
         at DynamicPage (app/dynamic/page.tsx:4:31)
       2 |
       3 | export async function readCookie(): Promise<string> {
     > 4 |   const store = await cookies()
         |                              ^
       5 |   return store.get('probe')?.value ?? 'none'
       6 | }
       7 |"
    `
    )
  })
})

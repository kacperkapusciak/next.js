// Ported from test/e2e/app-dir/actions/app-action.test.ts
// Sandbox: fresh
// Inlines test/e2e/app-dir/app-action-error-tests.ts and app-action-module-tests.ts
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage, waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay } from '../../../../support/overlay.ts'
import {
  appActionSetup,
  expectText,
  GENERIC_RSC_ERROR,
  isNextDeploy,
  isNextStart,
  text,
} from './app-action.util.ts'

const { listClientChunks } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const isRspack = !!process.env.NEXT_RSPACK

// increment to trigger deploy tests: v1
test.describe('app-dir action handling', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/actions/app-action.test.ts',
    setup: appActionSetup,
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextStart) {
    test('should output exportName and filename info in manifest', async () => {
      const referenceManifest = await next.call<
        Record<'node' | 'edge', Record<string, { filename: string; exportedName: string }>>
      >('readJSON', `${next.distDir}/server/server-reference-manifest.json`)
      const foundExportNames: string[] = []

      for (const item in referenceManifest.node) {
        try {
          const itemInfo = referenceManifest.node[item]

          foundExportNames.push(itemInfo.exportedName)

          expect(typeof itemInfo.filename).toBe('string')
          // can be outside app dir but this test suite has them all in app
          expect(itemInfo.filename).toMatch(/^app\//)
          expect(typeof itemInfo.exportedName).toBe('string')
        } catch (err) {
          console.error(`Invalid action entry ${item}`, err)
          throw err
        }
      }
      for (const item in referenceManifest.edge) {
        try {
          const itemInfo = referenceManifest.edge[item]

          foundExportNames.push(itemInfo.exportedName)

          expect(typeof itemInfo.filename).toBe('string')
          expect(typeof itemInfo.exportedName).toBe('string')
        } catch (err) {
          console.error(`Invalid action entry ${item}`, err)
          throw err
        }
      }

      expect(foundExportNames).toContain('setCookie')
      expect(foundExportNames).toContain('getCookie')
      expect(foundExportNames).toContain('getHeader')
      expect(foundExportNames).toContain('setCookieWithMaxAge')
    })
  }

  test('should handle action correctly with middleware rewrite', async ({ browser }) => {
    await openPage(browser, next, '/rewrite-to-static-first')
    let actionRequestStatus: number | undefined

    livePage().on('response', async (res) => {
      if (res.url().includes('rewrite-to-static-first') && res.request().method() === 'POST') {
        actionRequestStatus = res.status()
      }
    })
    await browser.locator('#inc').click()

    await browser.locator('#count').waitFor({ timeout: 5_000 })
    await expect.poll(async () => Number(await text(browser, '#count')), { timeout: 3_000 }).toBe(1)

    expect(actionRequestStatus).toBe(200)
  })

  test('should handle basic actions correctly', async ({ browser }) => {
    await openPage(browser, next, '/server')

    const cnt = await text(browser, '#count')
    expect(cnt).toBe('0')

    await browser.locator('#inc').click()
    await expectText(browser, '#count', '1')

    await browser.locator('#inc').click()
    await expectText(browser, '#count', '2')
    await browser.locator('#double').click()
    await expectText(browser, '#count', '4')

    await browser.locator('#dec').click()
    await expectText(browser, '#count', '3')
  })

  if (!isNextDev) {
    test('should report errors with bad inputs correctly', async ({ browser }) => {
      await openPage(browser, next, '/error-handling', {
        pushErrorAsConsoleLog: true,
      })

      await browser.locator('#submit').click()

      await expect
        .poll(() => browserLogs(browser), { timeout: 3_000 })
        .toMatchObject(
          expect.arrayContaining([
            expect.objectContaining({
              message: expect.stringContaining(
                isNextDev
                  ? 'Cannot access value on the server.'
                  : GENERIC_RSC_ERROR.replace(/^Error: /, '')
              ),
            }),
          ])
        )
    })

    test('should propagate errors from a `text/plain` response to an error boundary', async ({
      browser,
    }) => {
      const customErrorText = 'Custom error!'
      await openPage(browser, next, '/error-handling', {
        beforePageLoad(page) {
          page.route('**/error-handling', async (route) => {
            const requestHeaders = await route.request().allHeaders()
            if (requestHeaders['next-action']) {
              await route.fulfill({
                status: 500,
                contentType: 'text/plain',
                body: customErrorText,
              })
            } else {
              await route.continue()
            }
          })
        },
      })

      await browser.locator('#submit-transition').click()
      const error = await text(browser, '#error-text', 10_000)
      expect(error).toBe(customErrorText)
    })

    test('should trigger an error boundary for action responses with an invalid content-type', async ({
      browser,
    }) => {
      const customErrorText = 'Custom error!'
      await openPage(browser, next, '/error-handling', {
        beforePageLoad(page) {
          page.route('**/error-handling', async (route) => {
            const requestHeaders = await route.request().allHeaders()
            if (requestHeaders['next-action']) {
              await route.fulfill({
                status: 500,
                contentType: 'application/json',
                body: JSON.stringify({ error: customErrorText }),
              })
            } else {
              await route.continue()
            }
          })
        },
      })

      await browser.locator('#submit-transition').click()
      const error = await text(browser, '#error-text', 10_000)
      expect(error).toBe('An unexpected response was received from the server.')
    })

    test('should error if server action arguments list is too long', async ({ browser }) => {
      await openPage(browser, next, '/too-many-args')
      const cliOutputIndex = (await next.get<string>('cliOutput')).length
      await browser.locator('#submit').click()
      const expectedError =
        'Error: Server Action arguments list is too long (1001). Maximum allowed is 1000.'

      const error = await text(browser, '#error-text', 10_000)
      if (isNextDev) {
        expect(error).toBe(expectedError)
      } else {
        expect(error).toBe(GENERIC_RSC_ERROR)
      }

      if (!isNextDeploy) {
        const cliOutput = (await next.get<string>('cliOutput')).slice(cliOutputIndex)
        expect(cliOutput).toContain(expectedError)
        expect(cliOutput).not.toContain('Action was called')
      }
    })
  }

  test('should support headers and cookies', async ({ browser }) => {
    await openPage(browser, next, '/header')

    await browser.locator('#cookie').click()
    await expect(async () => {
      const res = (await browser.locator('h1').first().textContent())!
      const id = res.split(':', 2)
      expect(id[0]).toBeDefined()
      expect(id[0]).toBe(id[1])
    }).toPass({ timeout: 3_000 })

    await browser.locator('#header').click()
    await expectText(browser, 'h1', { contains: 'Mozilla' })

    // Set cookies
    await browser.locator('#setCookie').click()
    await expect(async () => {
      const res = await text(browser, 'h1')
      const id = res.split(':', 3)

      expect(id[0]).toBeDefined()
      expect(id[0]).toBe(id[1])
      expect(id[0]).toBe(id[2])
    }).toPass({ timeout: 3_000 })
  })

  test.each([
    { description: 'with javascript', disableJavaScript: false },
    { description: 'no javascript', disableJavaScript: true },
  ])(
    'should support setting cookies when redirecting ($description)',
    async ({ disableJavaScript }, { browser }) => {
      await openPage(browser, next, '/mutate-cookie-with-redirect', {
        disableJavaScript,
      })
      expect(await text(browser, '#value')).toBe('<null>')

      await browser.locator('#update-cookie').click()
      await browser.locator('#redirect-target').waitFor({ timeout: 5_000 })

      expect(await text(browser, '#value')).toMatch(/\d+/)
      expect(await browser.evaluate<string>('document.cookie')).toMatch(
        /(?:^|(?:; ))testCookie=\d+/
      )
    }
  )

  test('should support headers in client imported actions', async ({ browser }) => {
    const logs: string[] = []
    await next.call('on', 'stdout', (log: string) => {
      logs.push(log)
    })
    await next.call('on', 'stderr', (log: string) => {
      logs.push(log)
    })

    const currentTimestamp = Date.now()

    await openPage(browser, next, '/client')
    await browser.locator('#get-header').click()

    // we don't have access to runtime logs on deploy
    if (!isNextDeploy) {
      await expect
        .poll(() => logs.some((log) => log.includes('accept header: text/x-component')), {
          timeout: 3_000,
        })
        .toBe(true)
    }

    await expect
      .poll(() => browser.evaluate<string>('document.cookie'), { timeout: 3_000 })
      .toContain('test-cookie')

    expect(
      await browser.evaluate<number>('+document.cookie.match(/test-cookie=(\\d+)/)[1]')
    ).toBeGreaterThanOrEqual(currentTimestamp)
  })

  if (!isNextDev) {
    test('should not log errors for non-action form POSTs', async ({ browser }) => {
      const logs: string[] = []
      await next.call('on', 'stdout', (log: string) => {
        logs.push(log)
      })
      await next.call('on', 'stderr', (log: string) => {
        logs.push(log)
      })

      await openPage(browser, next, '/non-action-form')
      await browser.locator('button').first().click()

      await expect.poll(() => browser.url(), { timeout: 3_000 }).toBe(`${next.url}/`)

      // we don't have access to runtime logs on deploy
      if (!isNextDeploy) {
        await expect
          .poll(() => logs.some((log) => log.includes('Failed to find Server Action "null"')), {
            timeout: 3_000,
          })
          .toBe(false)
      }
    })
  }

  test('should support setting cookies in route handlers with the correct overrides', async () => {
    const res = await fetch(`${next.url}/handler`)
    const setCookieHeader = res.headers.get('set-cookie')
    expect(setCookieHeader).toContain('bar=bar2; Path=/')
    expect(setCookieHeader).toContain('baz=baz2; Path=/')
    expect(setCookieHeader).toContain('foo=foo1; Path=/')
    expect(setCookieHeader).toContain('test1=value1; Path=/; Secure')
    expect(setCookieHeader).toContain('test2=value2; Path=/handler; HttpOnly')
  })

  test('should support formData and redirect', async ({ browser }) => {
    await openPage(browser, next, '/server')

    await browser.evaluate(`document.getElementById('name').value = 'test'`)
    await browser.locator('#submit').click()

    await expect
      .poll(() => browser.url(), { timeout: 3_000 })
      .toBe(`${next.url}/header?name=test&hidden-info=hi`)
  })

  test('should support .bind', async ({ browser }) => {
    await openPage(browser, next, '/server')

    await browser.evaluate(`document.getElementById('n').value = '123'`)
    await browser.locator('#minus-one').click()

    await expect.poll(() => browser.url(), { timeout: 3_000 }).toBe(`${next.url}/header?result=122`)
  })

  test('should support chained .bind', async ({ browser }) => {
    await openPage(browser, next, '/server')

    await browser.locator('#add3').click()

    await expect.poll(() => browser.url(), { timeout: 3_000 }).toBe(`${next.url}/header?result=6`)
  })

  test('should support notFound (javascript disabled)', async ({ browser }) => {
    await openPage(browser, next, '/server', {
      // TODO we should also test this with javascript on but not-found is not implemented yet.
      disableJavaScript: true,
    })

    await browser.locator('#nowhere').click()

    await expectText(browser, 'h1', 'my-not-found')
  })

  test('should support notFound', async ({ browser }) => {
    await openPage(browser, next, '/server')

    await browser.locator('#nowhere').click()

    // Until not-found page is resolved
    await expectText(browser, 'h1', 'my-not-found')

    // Should have default noindex meta tag
    expect(await browser.locator('meta[name="robots"]').first().getAttribute('content')).toBe(
      'noindex'
    )
  })

  test('should support uploading files', async ({ browser }) => {
    const logs: string[] = []
    await next.call('on', 'stdout', (log: string) => {
      logs.push(log)
    })
    await next.call('on', 'stderr', (log: string) => {
      logs.push(log)
    })

    await openPage(browser, next, '/server')

    // Fake a file to upload
    await browser.evaluate(`(() => {
      const file = new File(['hello'], 'hello你好テスト.txt', { type: 'text/plain' });
      const list = new DataTransfer();
      list.items.add(file);
      document.getElementById('file').files = list.files;
    })()`)

    await browser.locator('#upload').click()

    // we don't have access to runtime logs on deploy
    if (!isNextDeploy) {
      await expect
        .poll(() => logs.some((log) => log.includes('File name: hello你好テスト.txt size: 5')), {
          timeout: 3_000,
        })
        .toBe(true)
    }
  })

  test('should support hoc auth wrappers', async ({ browser }) => {
    await openPage(browser, next, '/header')
    await browser.evaluate(`document.cookie = 'auth=0'`)

    await browser.locator('#authed').click()

    await expectText(browser, 'h1', isNextDev ? 'Error: Unauthorized request' : GENERIC_RSC_ERROR)

    await browser.evaluate(`document.cookie = 'auth=1'`)

    await browser.locator('#authed').click()

    await expectText(browser, 'h1', 'Prefix: HELLO, WORLD')
  })

  test('should support importing actions in client components', async ({ browser }) => {
    await openPage(browser, next, '/client')

    const cnt = await text(browser, '#count')
    expect(cnt).toBe('0')

    await browser.locator('#inc').click()
    await expectText(browser, '#count', '1')

    await browser.locator('#inc').click()
    await expectText(browser, '#count', '2')

    await browser.locator('#double').click()
    await expectText(browser, '#count', '4')
    await browser.locator('#dec').click()
    await expectText(browser, '#count', '3')
  })

  // Skip in deployment mode: there might be multiple function instances with their own
  // app/shared/action.js and thus multiple instances of the counter.
  if (!isNextDeploy) {
    test('should support importing the same action module instance in both server and action layers', async ({
      browser,
    }) => {
      await openPage(browser, next, '/shared')

      const v = await text(browser, '#value')
      expect(v).toBe('Value = 0')

      await browser.locator('#server-inc').click()
      await expectText(browser, '#value', 'Value = 1')

      await browser.locator('#client-inc').click()
      await expectText(browser, '#value', 'Value = 2')
    })
  }

  if (!isNextDev) {
    test('should be possible to catch network errors', async ({ browser }) => {
      await openPage(browser, next, '/catching-error', {
        recordLogs: true,
        beforePageLoad(page) {
          page.route('**/catching-error', (route) => {
            if (route.request().method() !== 'POST') {
              route.fallback()
              return
            }

            route.abort('internetdisconnected')
          })
        },
      })

      await browser.locator('#good-action').click()

      // verify that the app didn't crash after the error was thrown
      expect(await text(browser, '#submitted-msg')).toBe('Submitted!')

      // Verify that the catch log was printed
      const logs = await browserLogs(browser)
      expect(logs.some((log) => log.message === 'error caught in user code')).toBe(true)
    })

    test('should be possible to catch regular errors', async ({ browser }) => {
      await openPage(browser, next, '/catching-error', { recordLogs: true })

      await browser.locator('#bad-action').click()

      // verify that the app didn't crash after the error was thrown
      expect(await text(browser, '#submitted-msg')).toBe('Submitted!')

      // Verify that the catch log was printed
      const logs = await browserLogs(browser)
      expect(logs.some((log) => log.message === 'error caught in user code')).toBe(true)
    })
  }

  // we don't have access to runtime logs on deploy
  if (!isNextDeploy) {
    test('should keep action instances identical', async ({ browser }) => {
      const logs: string[] = []
      await next.call('on', 'stdout', (log: string) => {
        logs.push(log)
      })

      await openPage(browser, next, '/identity')

      await browser.locator('button').first().click()

      await expect.poll(() => logs.join(''), { timeout: 3_000 }).toContain('result: true')
    })
  }

  if (isNextStart) {
    test('should not expose action content in sourcemaps', async () => {
      // We check all sourcemaps in the `static` folder for sensitive information given that chunking
      const sourcemaps = await listClientChunks(join(next.testDir, next.distDir)).then((files) =>
        Promise.all(
          files
            .filter((f) => f.endsWith('.js.map'))
            .map((f) =>
              fs.readFile(join(next.testDir, next.distDir, f), {
                encoding: 'utf8',
              })
            )
        )
      )

      expect(sourcemaps.length).toBeGreaterThan(0)

      for (const sourcemap of sourcemaps) {
        expect(sourcemap).not.toContain('this_is_sensitive_info')
      }
    })
  }

  // Webpack dev compiles these routes in a separate fixture.
  if (!isNextDev || isTurbopack || isRspack) {
    if (isNextDev) {
      test.describe('"use server" export values', () => {
        test('should error when exporting non async functions at build time', async ({
          browser,
        }) => {
          const filePath = 'app/server/actions.js'
          const origContent = await next.call<string>('readFile', filePath)

          try {
            await openPage(browser, next, '/server')

            const cnt = await text(browser, 'h1')
            expect(cnt).toBe('0')

            // This can be caught by SWC directly
            await next.patchFile(filePath, origContent + '\n\nexport const foo = 1')

            await overlay(browser).waitForRedbox()
            expect(await overlay(browser).getRedboxSource()).toContain(
              'Only async functions are allowed to be exported in a "use server" file.'
            )
          } finally {
            await next.patchFile(filePath, origContent)
          }
        })
      })

      test.describe('HMR', () => {
        test('should support updating the action', async ({ browser }) => {
          const filePath = 'app/server/actions-3.js'
          const origContent = await next.call<string>('readFile', filePath)

          try {
            await openPage(browser, next, '/server')

            const cnt = await text(browser, '#count')
            expect(cnt).toBe('0')

            await browser.locator('#inc').click()
            await expectText(browser, '#count', '1')

            await next.patchFile(
              filePath,
              origContent.replace('return value + 1', 'return value + 1000')
            )

            await expect(async () => {
              await browser.locator('#inc').click()
              await waitForIdleNetwork()
              const val = Number(await text(browser, '#count'))
              // An unrelated Fast Refresh can reload the page while the test is
              // running, resetting the counter before the updated action runs.
              expect(val).toBeGreaterThanOrEqual(1000)
            }).toPass({ timeout: 10_000 })
          } finally {
            await next.patchFile(filePath, origContent)
          }
        })
      })

      test('should bundle external libraries if they are on the action layer', async () => {
        await fetch(`${next.url}/client`)
        const pageBundle = await fs.readFile(
          join(next.testDir, next.distDir, 'server', 'app', 'client', 'page.js'),
          { encoding: 'utf8' }
        )
        if (isTurbopack) {
          const chunkPaths = pageBundle.matchAll(/R\.c\("([^"]*)"\)/g)
          const reads = [...chunkPaths].map(async (match) => {
            const bundle = await fs.readFile(
              join(next.testDir, next.distDir, ...match[1].split(/[\\/]/g)),
              { encoding: 'utf8' }
            )
            return bundle.includes('node_modules/nanoid/index.js')
          })

          expect(await Promise.all(reads)).toContain(true)
        } else {
          expect(pageBundle).toContain('node_modules/nanoid/index.js')
        }
      })
    }

    test.describe('encryption', () => {
      test('should send encrypted values from the closed over closure', async () => {
        const res = await fetch(`${next.url}/encryption`)
        const html = await res.text()
        expect(html).not.toContain('qwerty123')
        expect(html).not.toContain('some-module-level-encryption-value')
      })

      test('should be able to resolve other server actions and client components', async ({
        browser,
      }) => {
        await openPage(browser, next, '/encryption')
        expect(await text(browser, 'p')).toBe('initial')
        await browser.locator('button').first().click()

        await expectText(browser, 'p', 'hello from client')
      })
    })

    test.describe('server actions render client components', () => {
      test.describe('server component imported action', () => {
        test('should support importing client components from actions', async ({ browser }) => {
          await openPage(browser, next, '/server/action-return-client-component')
          await browser.locator('#trigger-component-load').click()
          expect(await text(browser, '#client-component', 10_000)).toBe('Hello World')
        })
      })

      // Server Component -> Client Component -> Server Action (imported from client component) -> Import Client Component is not not supported yet.
      test.describe('client component imported action', { skip: 'not supported yet' }, () => {
        test('should support importing client components from actions', async ({ browser }) => {
          await openPage(browser, next, '/client/action-return-client-component')
          await browser.locator('#trigger-component-load').click()
          expect(await text(browser, '#client-component', 10_000)).toBe('Hello World')
        })
      })
    })
  }
})

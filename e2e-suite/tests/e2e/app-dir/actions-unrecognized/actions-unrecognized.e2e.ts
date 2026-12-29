// Ported from test/e2e/app-dir/actions-unrecognized/actions-unrecognized.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlayBrowser } from '../../../../support/overlay.ts'

const { createRequestTracker } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/request-tracker.ts')
>('test/lib/e2e-utils/request-tracker.ts')

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('unrecognized server actions', () => {
  const unrecognizedActionId = '0'.repeat(42)

  const next = createNextApp({
    source: 'test/e2e/app-dir/actions-unrecognized/actions-unrecognized.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let cliOutputPosition: number = 0
  test.beforeEach(async () => {
    cliOutputPosition = (await next.get<string>('cliOutput')).length
  })
  const getLogs = async () => (await next.get<string>('cliOutput')).slice(cliOutputPosition)

  // This is disabled when deployed because the 404 page will be served as a static route
  // which will not support POST requests, and will return a 405 instead.
  if (!isNextDeploy) {
    test('should 404 when POSTing a non-server-action request to a nonexistent page', async () => {
      const res = await fetch(`${next.url}/non-existent-route`, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: 'foo=bar',
      })

      const cliOutput = await getLogs()
      expect(cliOutput).not.toContain('TypeError')
      expect(cliOutput).not.toContain(
        'Missing `origin` header from a forwarded Server Actions request'
      )
      expect(res.status).toBe(404)
    })

    for (const { idType, actionId, expectedStatus, expectedError } of [
      {
        idType: 'malformed',
        actionId: '123',
        expectedStatus: 400,
        expectedError: outdent`
          The Server Reference ID did not match the expected format. Received "123".
          Read more: https://nextjs.org/docs/messages/failed-to-find-server-action
        `,
      },
      {
        idType: 'plausible but missing',
        actionId: unrecognizedActionId,
        expectedStatus: 409,
        expectedError: outdent`
          Failed to find Server Action "${unrecognizedActionId}". This request might be from an older or newer deployment.
          Read more: https://nextjs.org/docs/messages/failed-to-find-server-action
        `,
      },
      {
        // A well-known property name is excluded from server reference
        // validation in the module map (so framework reflection probes don't
        // throw), which means the lookup returns undefined rather than throwing.
        // We should still surface a diagnosable error instead of a TypeError.
        idType: 'well-known property name',
        actionId: 'toString',
        expectedStatus: 400,
        expectedError: outdent`
          The Server Reference ID did not match the expected format. Received "toString".
          Read more: https://nextjs.org/docs/messages/failed-to-find-server-action
        `,
      },
    ]) {
      test.describe(`with a ${idType} id`, () => {
        test.each([
          {
            // encodeReply encodes simple args as plaintext.
            name: 'plaintext',
            request: {
              contentType: 'text/plain;charset=UTF-8',
              body: '{}',
            },
          },
          {
            // encodeReply encodes complex args as FormData.
            // this body is empty and wouldn't match how react encodes an action, but it should be rejected
            // before we even get to parsing the FormData, so it doesn't really matter.
            name: 'form-data/multipart',
            request: {
              body: new FormData(),
            },
          },
        ])(
          'should reject a server action POST to a nonexistent page: $name',
          async ({ request: { contentType, body } }) => {
            const res = await fetch(`${next.url}/non-existent-route`, {
              method: 'POST',
              headers: {
                'next-action': actionId,
                ...(contentType ? { 'content-type': contentType } : undefined),
              },
              body,
            })

            expect(res.status).toBe(expectedStatus)

            // The response can reach the test before the server's stderr does.
            await expect.poll(getLogs, { timeout: 3_000 }).toContain(expectedError)
            const cliOutput = await getLogs()
            expect(cliOutput).not.toContain('TypeError')
            expect(cliOutput).not.toContain(
              'Missing `origin` header from a forwarded Server Actions request'
            )
          }
        )
      })
    }
  }

  test('should error when POSTing a urlencoded action to a nonexistent page', async () => {
    const res = await fetch(`${next.url}/non-existent-route`, {
      method: 'POST',
      headers: {
        'next-action': '123',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'foo=bar',
    })

    // On deploy, this would hit the 404 route which is a static page, and returns a 405 instead.
    expect([405, 404]).toContain(res.status)
  })

  for (const runtime of ['nodejs', 'edge']) {
    test.describe(`should error and log a warning when submitting a server action with an unrecognized ID - ${runtime}`, () => {
      test.each([
        {
          description: 'a malformed ID',
          actionId: '123',
          expectedStatus: 400,
          expectedBody: 'Invalid Server Action request.',
          expectedError: 'Invalid Server Actions request.',
        },
        {
          description: 'a plausible but missing ID',
          actionId: unrecognizedActionId,
          expectedStatus: 409,
          expectedBody: 'Server Action unavailable.',
          expectedError: outdent`
              Failed to find Server Action "${unrecognizedActionId}". This request might be from an older or newer deployment.
              Read more: https://nextjs.org/docs/messages/failed-to-find-server-action
            `,
        },
      ])(
        'should reject an MPA action with $description',
        async ({ actionId, expectedStatus, expectedBody, expectedError }) => {
          const boundary = '----nextjs-test-boundary'
          const body = `--${boundary}\r\nContent-Disposition: form-data; name="$ACTION_ID_${actionId}"\r\n\r\n\r\n--${boundary}--\r\n`

          const response = await fetch(`${next.url}/${runtime}/unrecognized-action`, {
            method: 'POST',
            headers: {
              'content-type': `multipart/form-data; boundary=${boundary}`,
            },
            body,
          })

          expect(response.status).toBe(expectedStatus)
          expect(response.headers.get('content-type')).toMatch(/^text\/plain/)
          expect(await response.text()).toBe(expectedBody)

          if (!isNextDeploy) {
            await expect.poll(getLogs, { timeout: 3_000 }).toContain(expectedError)
          }
        }
      )

      const testUnrecognizedActionSubmission = async (
        browser: Browser,
        {
          formId,
          disableJavaScript,
        }: {
          formId: string
          disableJavaScript: boolean
        }
      ) => {
        await openPage(browser, next, `/${runtime}/unrecognized-action`, {
          disableJavaScript,
        })
        const requestTracker = createRequestTracker(overlayBrowser(browser))

        const [_, response] = await requestTracker.captureResponse(
          async () => await browser.locator(`form#${formId} button[type="submit"]`).click(),
          {
            request: {
              method: 'POST',
              pathname: `/${runtime}/unrecognized-action`,
            },
          }
        )

        if (!disableJavaScript) {
          // A fetch action, sent via the router.
          expect(response.status()).toBe(409)
          // NOTE: we cannot validate the response text, because playwright hangs on `response.text()` for some reason.
          expect(response.headers()['content-type']).toMatch(/^text\/plain/)

          // The submission should throw and trigger our error boundary.
          await expect(browser.locator('#error-boundary')).toHaveText(
            /Error boundary: Server Action ".+?" was not found on the server\./
          )

          // We responded with a 409, but we shouldn't trigger a not-found (either a custom or a default one)
          expect(await browser.locator('body').textContent()).not.toContain('Not found')
          expect(await browser.locator('body').textContent()).not.toContain('my-not-found')

          if (!isNextDeploy) {
            await expect.poll(getLogs, { timeout: 3_000 }).toContain(outdent`
              Failed to find Server Action "${unrecognizedActionId}". This request might be from an older or newer deployment.
              Read more: https://nextjs.org/docs/messages/failed-to-find-server-action
            `)
          }
        } else {
          // An MPA action, sent without JS.
          expect(response.status()).toBe(409)
          expect(response.headers()['content-type']).toMatch(/^text\/plain/)
          await expect(browser.locator('body')).toHaveText('Server Action unavailable.')

          if (!isNextDeploy) {
            await expect
              .poll(getLogs, { timeout: 3_000 })
              .toContain(
                `Error: Failed to find Server Action "${unrecognizedActionId}". This request might be from an older or newer deployment`
              )
          }
        }
      }

      test.each([
        {
          description: 'js enabled',
          disableJavaScript: false,
        },
        {
          description: 'js disabled',
          disableJavaScript: true,
        },
      ])(
        'server action invoked via form - $description',
        async ({ disableJavaScript }, { browser }) => {
          await testUnrecognizedActionSubmission(browser, {
            formId: 'form-direct',
            disableJavaScript,
          })
        }
      )

      // these forms rely on client-side JS, so we can't test them with JS disabled
      test.each([
        {
          description: 'with simple argument',
          formId: 'form-simple-argument',
        },
        {
          description: 'with complex argument',
          formId: 'form-complex-argument',
        },
      ])('server action invoked from JS - $description', async ({ formId }, { browser }) => {
        await testUnrecognizedActionSubmission(browser, {
          formId,
          disableJavaScript: false,
        })
      })
    })
  }
})

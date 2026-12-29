// Ported from test/e2e/fetch-failures-have-good-stack-traces-in-edge-runtime/fetch-failures-have-good-stack-traces-in-edge-runtime.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import stripAnsi from 'strip-ansi'
import { expect } from 'e2e'
import { expectGate, forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectRedbox } from '../../../support/overlay.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe(
  'fetch failures have good stack traces in edge runtime',
  { skip: forceGate('!deploy') },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/fetch-failures-have-good-stack-traces-in-edge-runtime/fetch-failures-have-good-stack-traces-in-edge-runtime.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // TODO: Failure is not specific to Turbopack, edge runtime errors don't have source maps applied.
    test(
      'when awaiting `fetch` using an unknown domain, stack traces are preserved',
      { fail: expectGate('!(turbopack && start)') },
      async ({ browser }) => {
        const outputIndex = (await next.get<string>('cliOutput')).length
        await openPage(browser, next, '/api/unknown-domain')

        if (isNextStart) {
          expect((await next.get<string>('cliOutput')).slice(outputIndex)).toMatch(
            /at.+\/pages\/api\/unknown-domain.js/
          )
        } else if (isNextDev) {
          const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
          expect(output).toContain(
            '⨯ Error [TypeError]: fetch failed' +
              '\n    at anotherFetcher (src/fetcher.js:6:16)' +
              '\n    at fetcher (src/fetcher.js:2:16)' +
              '\n    at UnknownDomainEndpoint (pages/api/unknown-domain.js:6:16)' +
              '\n  4 |' +
              '\n  5 | async function anotherFetcher(...args) {' +
              '\n> 6 |   return await fetch(...args)' +
              '\n    |                ^' +
              '\n  7 | }' +
              '\n  8 |'
          )
          // The failed Edge request is logged once.
          expect(output.split('⨯ Error [TypeError]: fetch failed')).toHaveLength(2)

          // Turbopack produces incorrect mappings in the sourcemap.
          await expectRedbox(
            browser,
            `
         {
           "description": "fetch failed",
           "environmentLabel": null,
           "label": "Runtime TypeError",
           "source": "src/fetcher.js (6:16) @ anotherFetcher
         > 6 |   return await fetch(...args)
             |                ^",
           "stack": [
             "anotherFetcher src/fetcher.js (6:16)",
             "fetcher src/fetcher.js (2:16)",
             "UnknownDomainEndpoint pages/api/unknown-domain.js (6:16)",
           ],
         }
        `
          )
        }
      }
    )

    // TODO: It need to have source maps picked up by node.js
    test(
      'when returning `fetch` using an unknown domain, stack traces are preserved',
      { fail: expectGate('FIXME') },
      async ({ browser }) => {
        await openPage(browser, next, '/api/unknown-domain-no-await')

        await expect
          .poll(async () => stripAnsi(await next.get<string>('cliOutput')), { timeout: 30_000 })
          .toMatch(/at.+\/pages\/api\/unknown-domain-no-await.ts:4/)
      }
    )
  }
)

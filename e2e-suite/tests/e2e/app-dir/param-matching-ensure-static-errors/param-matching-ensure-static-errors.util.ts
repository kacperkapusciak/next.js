import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

// Ports `test/e2e/app-dir/param-matching-ensure-static-errors-test-utils.ts`.

const configurationCases: Record<string, Array<[string, string]>> = {
  'matching-modes': [
    ['same-page', 'fallback'],
    ['dynamic', 'dynamic'],
    ['inherited', 'fallback'],
  ],
  'route-configurations': [
    ['generated', 'fallback'],
    ['instant-false', 'fallback'],
    ['parallel', 'fallback'],
  ],
  'static-validation': [],
}

export function registerParamMatchingEnsureStaticErrors(
  app: Pick<NextAppOptions, 'source' | 'hostEnv'>,
  group: 'matching-modes' | 'route-configurations' | 'static-validation'
) {
  const next = createNextApp({ ...app, setup: { skipStart: true } })
  test.beforeAll(async () => {
    await next.start()
    if (isNextDev) {
      await next.call('start')
    }
  })
  test.afterAll(() => next.stop())

  async function expectError(
    browser: Browser,
    route: string,
    pathname: string,
    message: string,
    redboxState: 'open' | 'collapsed' = 'open'
  ) {
    if (isNextDev) {
      await openPage(browser, next, pathname)
      const errors = overlay(browser)
      if (redboxState === 'collapsed') {
        // Static validation is reported as an issue after the dev render;
        // configuration errors throw before rendering and open the overlay.
        await errors.openRedbox()
      } else {
        await errors.waitForRedbox()
      }
      expect(await errors.getRedboxDescription()).toContain(message)
    } else {
      const result = await next.call<{ exitCode: number; cliOutput: string }>('build', {
        args: ['--debug-build-paths', `app/${route}/**/page.tsx`],
      })
      expect(result.cliOutput).not.toContain('did not match any files')
      expect(result.cliOutput).toContain(message)
      expect(result.exitCode).toBe(1)
    }
  }

  const cases = isNextDev
    ? [...configurationCases['matching-modes'], ...configurationCases['route-configurations']]
    : configurationCases[group]

  if (cases.length > 0) {
    test.each(cases)(
      'rejects %s matching with a useful configuration error',
      async (route, mode, { browser }) => {
        await expectError(
          browser,
          route,
          `/${route}/seed`,
          `Route "/${route}/[slug]" cannot configure parameter "slug" as "${mode}" with \`ensureStatic = "navigation"\`. Use "blocking" or "not-found" parameter matching, or remove the navigation constraint.`
        )
      }
    )
  }

  if (isNextDev || group === 'static-validation') {
    test('still requires GSP examples for explicitly blocking params', async ({ browser }) => {
      await expectError(
        browser,
        'missing',
        '/missing/seed',
        '`ensureStatic = "navigation"` requires an exported `generateStaticParams()` function'
      )
    })

    test('still requires every parameter in the GSP result', async ({ browser }) => {
      await expectError(
        browser,
        'incomplete',
        '/incomplete/t1/b1',
        'Routes using `ensureStatic = "navigation"` must return every dynamic route parameter. Missing: "bottom"'
      )
    })

    test('does not let blocking or instant=false bypass navigation validation', async ({
      browser,
    }) => {
      await expectError(
        browser,
        'runtime-data',
        '/runtime-data/seed',
        'on a route that must be fully static',
        'collapsed'
      )
    })
  }
}

/** The body of `param-matching-ensure-static-errors.test.ts`. */
export function registerMatchingModeErrors(app: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  // These apps deliberately reject configuration or static validation and cannot
  // be deployed. Build each real route in isolation.
  test.describe('param-matching-ensure-static-errors', { skip: forceGate('!deploy') }, () => {
    registerParamMatchingEnsureStaticErrors(app, 'matching-modes')
  })
}

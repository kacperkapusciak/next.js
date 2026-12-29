import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextInstance } from '../../../../../test/lib/e2e-utils/index.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { loadRepoHelper, overlayBrowser } from '../../../../support/overlay.ts'

export const {
  createGetInstantInsight,
  extractBuildValidationError,
  parseValidationMessages,
  waitForValidation,
} = await loadRepoHelper<typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')>(
  'test/lib/e2e-utils/instant-validation.ts'
)

interface BuildResult {
  exitCode: number | NodeJS.Signals
  cliOutput: string
}

// The repo's version calls Jest's `expect`, which has no matchers during an e2e test.
export function expectBuildValidationSkipped(result: BuildResult) {
  // Check the logs before checking the error code.
  // If it fails, the logs are more likely to show a useful reason than an error code.
  expect(result.cliOutput).not.toContain('Build-time instant validation failed')
  expect(parseValidationMessages(result.cliOutput)).toHaveLength(0)
  expect(result.exitCode).toBe(0)
}

/** The setup that every instant validation suite repeats. Call it inside a `describe`. */
export function setupInstantValidation(source: string) {
  const next = createNextApp({
    source,
    setup: { skipStart: true, env: { NEXT_TEST_LOG_VALIDATION: '1' } },
  })

  test.beforeAll(async () => {
    await next.start()
    if (isNextDev) {
      await next.call('start')
      return
    }
    const result = await next.call<BuildResult>('build', {
      args: ['--experimental-build-mode', 'compile'],
    })
    if (result.exitCode !== 0) {
      throw new Error(
        `Build exited with exit code ${result.exitCode}. CLI Output:\n\n${result.cliOutput}`
      )
    }
  })
  test.afterAll(() => next.stop())
  if (!isNextDev) {
    test.afterEach(async () => {
      await next.call('stop')
    })
  }

  let currentCliOutputIndex = 0
  test.beforeEach(async () => {
    currentCliOutputIndex = (await next.get<string>('cliOutput')).length
  })

  function getCliOutputSinceMark(): string {
    if (next.cliOutput.length < currentCliOutputIndex) {
      currentCliOutputIndex = 0
    }
    return next.cliOutput.slice(currentCliOutputIndex)
  }

  const readInsight = createGetInstantInsight(
    getCliOutputSinceMark,
    next as unknown as NextInstance
  )

  return {
    next,
    getCliOutputSinceMark,
    getInstantInsight: (browser: Browser) => readInsight(overlayBrowser(browser)),
    prerender: (pathname: string) =>
      next.call<BuildResult>('build', {
        args: [
          '--experimental-build-mode',
          'generate',
          '--debug-build-paths',
          `app${pathname}/page.tsx`,
        ],
      }),
  }
}

import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { EnsureStatic as EnsureStaticConfig } from '../../../../../packages/next/dist/build/segment-config/app/app-segment-config.d.ts'
import type { NextInstance } from '../../../../../test/lib/e2e-utils/index.ts'
import { createNextApp, isNextDev, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay, overlayBrowser } from '../../../../support/overlay.ts'

const { createRedboxSnapshot: createRepoRedboxSnapshot } = await loadRepoHelper<
  typeof import('../../../../../test/lib/add-redbox-matchers.ts')
>('test/lib/add-redbox-matchers.ts')

const createRedboxSnapshot = (browser: Browser, next: NextApp) =>
  createRepoRedboxSnapshot(overlayBrowser(browser), next as unknown as NextInstance)

// The repo compiles without strict null checks, so its type leaves out `undefined`.
type EnsureStatic = EnsureStaticConfig | undefined

interface BuildResult {
  exitCode: number | NodeJS.Signals
  cliOutput: string
}

// `ensureStatic` validation errors are thrown before render,
// so we expect them to appear quickly.
// This test suite has many cases, and waiting for the default 5000ms
// just to determine whether a redbox is shown makes it take a long time.
const REDBOX_WAIT_OPTS = { waitInMs: 1000 }

function setupEnsureStaticConfigValidation(source: string) {
  const next = createNextApp({ source, setup: { skipStart: !isNextDev } })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.beforeAll(async () => {
    if (!isNextDev) {
      const result = await next.call<BuildResult>('build', {
        args: ['--experimental-build-mode', 'compile'],
      })
      if (result.exitCode !== 0) {
        throw new Error('Failed to build. CLI Output:\n\n' + result.cliOutput)
      }
    }
  })

  const prerenderPattern = async (pattern: string) => {
    const args = ['--experimental-build-mode', 'generate', '--debug-build-paths', pattern]
    const result = await next.call<BuildResult>('build', { args })
    if (result.cliOutput.includes(`Pattern "${pattern}" did not match any files`)) {
      throw new Error(`Pattern "${pattern}" did not match any files`)
    }
    return result
  }

  return { next, prerenderPattern }
}

export function registerEnsureStaticNestingTests(source: string, parents: readonly EnsureStatic[]) {
  const { next, prerenderPattern } = setupEnsureStaticConfigValidation(source)

  test.describe('nesting ensureStatic', () => {
    const ALWAYS_ALLOWED_NESTINGS = [
      [undefined, true],
      ['auto', true],
    ] as const

    const ANYTHING_CAN_BE_NESTED = new Map<EnsureStatic, boolean>([
      // Everything can be nested under undefined.
      [undefined, true],
      ['auto', true],
      ['shell', true],
      ['prefetch', true],
      ['navigation', true],
      [false, true],
    ])

    const isNestingValid = new Map<EnsureStatic, Map<EnsureStatic, boolean>>([
      [undefined, ANYTHING_CAN_BE_NESTED],
      ['auto', ANYTHING_CAN_BE_NESTED],
      [
        'shell',
        new Map<EnsureStatic, boolean>([
          ...ALWAYS_ALLOWED_NESTINGS,
          // Only `"shell"`, `"prefetch"`, or `"navigation"`.
          ['shell', true],
          ['prefetch', true],
          ['navigation', true],
          [false, false],
        ]),
      ],
      [
        'prefetch',
        new Map<EnsureStatic, boolean>([
          // Only `"prefetch"` or `"navigation"`.
          ...ALWAYS_ALLOWED_NESTINGS,
          ['shell', false],
          ['prefetch', true],
          ['navigation', true],
          [false, false],
        ]),
      ],
      [
        'navigation',
        new Map<EnsureStatic, boolean>([
          ...ALWAYS_ALLOWED_NESTINGS,
          // Only `"navigation"`.
          ['shell', false],
          ['prefetch', false],
          ['navigation', true],
          [false, false],
        ]),
      ],
      [
        false,
        new Map<EnsureStatic, boolean>([
          ...ALWAYS_ALLOWED_NESTINGS,
          // Only `false` can be nested under `false`.
          ['shell', false],
          ['prefetch', false],
          ['navigation', false],
          [false, true],
        ]),
      ],
    ])

    for (const [parent, options] of isNestingValid) {
      if (!parents.includes(parent)) continue
      test.describe(`parent: ${parent}`, () => {
        for (const [child, isValid] of options) {
          test(`child: ${child} is accepted: ${isValid}`, async ({ browser }) => {
            const route = `/nested/parent-${parent}/child-${child}`

            const INVALID_CONFIG_MESSAGE = // `false` has a dedicated error message.
              parent === false || child === false
                ? `A child segment cannot override a parent segment with an incompatible \`ensureStatic\`.`
                : `A child segment cannot override a parent segment with a less-constrained \`ensureStatic\`.`

            if (isNextDev) {
              await openPage(browser, next, route)
              if (isValid) {
                await overlay(browser).waitForNoRedbox(REDBOX_WAIT_OPTS)
              } else {
                // Invalid nestings should error.
                await expectRedboxWith(
                  browser,
                  next,
                  {
                    label: 'Runtime Error',
                    description: expect.stringContaining(INVALID_CONFIG_MESSAGE),
                  },
                  REDBOX_WAIT_OPTS
                )
              }
            } else {
              const result = await prerenderPattern(`app/${route}/page.tsx`)
              if (isValid) {
                // Valid nestings should pass.
                expect(result.exitCode).toBe(0)
              } else {
                // Invalid nestings should error.
                expect(result.exitCode).toBe(1)
                expect(result.cliOutput).toContain(INVALID_CONFIG_MESSAGE)
              }
            }
          })
        }
      })
    }
  })
}

export function registerEnsureStaticSiblingSlotTests(source: string) {
  const { next, prerenderPattern } = setupEnsureStaticConfigValidation(source)

  test.describe('ensureStatic in sibling slots', () => {
    const cases: Array<{
      left: EnsureStatic
      right: EnsureStatic
      isValid: boolean
    }> = [
      // Compatible
      { left: undefined, right: 'prefetch', isValid: true },
      { left: 'auto', right: 'prefetch', isValid: true },
      { left: 'prefetch', right: 'prefetch', isValid: true },
      { left: false, right: false, isValid: true },
      // Incompatible
      { left: 'prefetch', right: 'shell', isValid: false },
      { left: 'shell', right: 'prefetch', isValid: false },
      { left: 'prefetch', right: false, isValid: false },
    ]
    for (const { left, right, isValid } of cases) {
      test(`left: ${left}, right: ${right} is accepted: ${isValid}`, async ({ browser }) => {
        const route = `/sibling-slots/left-${left}-right-${right}`

        const INVALID_CONFIG_MESSAGE = `Parallel slots cannot have incompatible \`ensureStatic\`.`

        if (isNextDev) {
          await openPage(browser, next, route)
          if (isValid) {
            // Valid combinations should pass.
            await overlay(browser).waitForNoRedbox(REDBOX_WAIT_OPTS)
          } else {
            // Invalid combinations should error.
            await expectRedboxWith(
              browser,
              next,
              {
                label: 'Runtime Error',
                description: expect.stringContaining(INVALID_CONFIG_MESSAGE),
              },
              REDBOX_WAIT_OPTS
            )
          }
        } else {
          const result = await prerenderPattern(`app/${route}/*/page.tsx`)
          if (isValid) {
            // Valid combinations should pass.
            expect(result.exitCode).toBe(0)
          } else {
            // Invalid combinations should error.
            expect(result.exitCode).toBe(1)
            expect(result.cliOutput).toContain(INVALID_CONFIG_MESSAGE)
          }
        }
      })
    }
  })
}

async function expectRedboxWith(
  browser: Browser,
  next: NextApp,
  matcher: { label: string; description: unknown },
  options?: { waitInMs: number }
) {
  await overlay(browser).waitForRedbox(options)
  expect(await createRedboxSnapshot(browser, next)).toEqual(expect.objectContaining(matcher))
}

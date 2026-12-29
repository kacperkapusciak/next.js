// Ported from test/e2e/app-dir-export/test/dynamicapiroute-force.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runTests } from './app-dir-export.util.ts'

const source = 'test/e2e/app-dir-export/test/dynamicapiroute-force.test.ts'

// These cases patch fixture files and manually run local builds.
// @force-gate !deploy
test.describe(
  'app dir - with output export - dynamic api route',
  { skip: forceGate('!deploy') },
  () => {
    const rows: { dynamicApiRoute: string; expectedErrMsg?: string }[] = [
      { dynamicApiRoute: "'force-static'" },
      {
        dynamicApiRoute: "'force-dynamic'",
        expectedErrMsg:
          'export const dynamic = "force-dynamic" on page "/api/json" cannot be used with "output: export".',
      },
    ]
    for (const { dynamicApiRoute, expectedErrMsg } of rows) {
      test.describe(`should work in prod with dynamicApiRoute ${dynamicApiRoute}`, () => {
        runTests({ source, dynamicApiRoute, expectedErrMsg })
      })
    }
  }
)

// Ported from test/e2e/app-dir-export/test/dynamicapiroute.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runTests } from './app-dir-export.util.ts'

const source = 'test/e2e/app-dir-export/test/dynamicapiroute.test.ts'

// These cases patch fixture files and manually run local builds.
// @force-gate !deploy
test.describe(
  'app dir - with output export - dynamic api route',
  { skip: forceGate('!deploy') },
  () => {
    const rows: { dynamicApiRoute: string; expectedErrMsg?: string }[] = [
      {
        dynamicApiRoute: 'undefined',
        expectedErrMsg:
          'export const dynamic = "force-static"/export const revalidate not configured on route',
      },
      { dynamicApiRoute: "'error'" },
    ]
    for (const { dynamicApiRoute, expectedErrMsg } of rows) {
      test.describe(`should work in prod with dynamicApiRoute ${dynamicApiRoute}`, () => {
        runTests({ source, dynamicApiRoute, expectedErrMsg })
      })
    }
  }
)

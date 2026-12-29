// Ported from test/e2e/app-dir-export/test/dynamicpage-force.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runTests } from './app-dir-export.util.ts'

const source = 'test/e2e/app-dir-export/test/dynamicpage-force.test.ts'

// These cases patch fixture files and manually run local builds.
// @force-gate !deploy
test.describe(
  'app dir - with output export - dynamic api route',
  { skip: forceGate('!deploy') },
  () => {
    const rows: { dynamicPage: string; expectedErrMsg?: string }[] = [
      { dynamicPage: "'force-static'" },
      {
        dynamicPage: "'force-dynamic'",
        expectedErrMsg:
          'Page with `dynamic = "force-dynamic"` couldn\'t be exported. `output: "export"` requires all pages be renderable statically',
      },
    ]
    for (const { dynamicPage, expectedErrMsg } of rows) {
      test.describe(`should work in prod with dynamicPage ${dynamicPage}`, () => {
        runTests({ source, dynamicPage, expectedErrMsg })
      })
    }
  }
)

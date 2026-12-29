// Ported from test/e2e/app-dir-export/test/trailing-slash.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runTests } from './app-dir-export.util.ts'

const source = 'test/e2e/app-dir-export/test/trailing-slash.test.ts'

// These cases patch fixture files and manually run local builds.
// @force-gate !deploy
test.describe(
  'app dir - with output export - trailing slash',
  { skip: forceGate('!deploy') },
  () => {
    const rows = [{ trailingSlash: false }, { trailingSlash: true }]
    for (const { trailingSlash } of rows) {
      test.describe(`should work in prod with trailingSlash '${trailingSlash}'`, () => {
        runTests({ source, trailingSlash })
      })
    }
  }
)

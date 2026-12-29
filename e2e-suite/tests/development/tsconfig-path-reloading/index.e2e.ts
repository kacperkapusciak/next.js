// Ported from test/development/tsconfig-path-reloading/index.test.ts
import { test } from '@e2e-dev/web'
import { runTests } from './tsconfig-path-reloading.util.ts'

test.describe('tsconfig-path-reloading', () => {
  test.describe('tsconfig', () => {
    runTests({
      source: 'test/development/tsconfig-path-reloading/index.test.ts',
      testBaseUrl: true,
    })
  })
})

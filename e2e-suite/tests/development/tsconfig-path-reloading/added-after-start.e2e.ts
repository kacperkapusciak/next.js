// Ported from test/development/tsconfig-path-reloading/added-after-start.test.ts
import { test } from '@e2e-dev/web'
import { runTests } from './tsconfig-path-reloading.util.ts'

test.describe('tsconfig-path-reloading', () => {
  test.describe('tsconfig added after starting dev', () => {
    runTests({
      source: 'test/development/tsconfig-path-reloading/added-after-start.test.ts',
      testBaseUrl: true,
      addAfterStart: true,
    })
  })
})

// Ported from test/development/tsconfig-path-reloading/without-base-url.test.ts
import { test } from '@e2e-dev/web'
import { runTests } from './tsconfig-path-reloading.util.ts'

test.describe('tsconfig-path-reloading', () => {
  test.describe('tsconfig without baseUrl', () => {
    runTests({
      source: 'test/development/tsconfig-path-reloading/without-base-url.test.ts',
      testBaseUrl: false,
    })
  })
})

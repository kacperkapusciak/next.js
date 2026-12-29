// Ported from test/e2e/app-dir/parallel-routes-revalidation/parallel-routes-revalidation-refresh-dynamic.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runParallelRoutesRevalidationTests } from './parallel-routes-revalidation.util.ts'

// Run the revalidation cases in one deployment to share a single fixture cache.
test.describe('parallel-routes-revalidation', { skip: forceGate('!deploy') }, () => {
  runParallelRoutesRevalidationTests(
    'test/e2e/app-dir/parallel-routes-revalidation/parallel-routes-revalidation-refresh-dynamic.test.ts',
    'dynamic'
  )
})

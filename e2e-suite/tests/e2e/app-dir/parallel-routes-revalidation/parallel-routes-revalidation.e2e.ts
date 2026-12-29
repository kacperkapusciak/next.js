// Ported from test/e2e/app-dir/parallel-routes-revalidation/parallel-routes-revalidation.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import {
  isNextDeploy,
  runParallelRoutesRevalidationTests,
} from './parallel-routes-revalidation.util.ts'

test.describe('parallel-routes-revalidation', () => {
  runParallelRoutesRevalidationTests(
    'test/e2e/app-dir/parallel-routes-revalidation/parallel-routes-revalidation.test.ts',
    isNextDeploy ? 'all' : 'revalidation'
  )
})

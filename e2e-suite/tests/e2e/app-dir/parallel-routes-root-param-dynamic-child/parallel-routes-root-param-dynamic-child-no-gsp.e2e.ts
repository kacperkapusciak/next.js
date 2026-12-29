// Ported from test/e2e/app-dir/parallel-routes-root-param-dynamic-child/parallel-routes-root-param-dynamic-child-no-gsp.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import {
  registerWithoutGenerateStaticParams,
  setupDynamicChildTests,
} from './dynamic-child.util.ts'

// These cases share the original fixture in build/start and deploy.
test.describe('parallel-routes-root-param-dynamic-child', { skip: forceGate('dev') }, () => {
  registerWithoutGenerateStaticParams(
    setupDynamicChildTests(
      'test/e2e/app-dir/parallel-routes-root-param-dynamic-child/parallel-routes-root-param-dynamic-child-no-gsp.test.ts'
    )
  )
})

// Ported from test/development/basic/hmr/error-recovery-page-loads-yes-base-path-yes-asset-prefix.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runErrorRecoveryPageLoadsHmrTest } from './run-error-recovery-hmr-test.util.ts'

const nextConfig = { basePath: '/docs', assetPrefix: '/asset-prefix' }

// Webpack and Rspack run these cases in the original trace fixture.
// @force-gate turbopack
test.describe(
  `HMR - Error Recovery, nextConfig: ${JSON.stringify(nextConfig)}`,
  { skip: forceGate('turbopack') },
  () => {
    runErrorRecoveryPageLoadsHmrTest({
      source:
        'test/development/basic/hmr/error-recovery-page-loads-yes-base-path-yes-asset-prefix.test.ts',
      nextConfig,
    })
  }
)

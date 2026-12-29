// Ported from test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-build-id.test.ts
import { describeDeploymentCacheIsolation } from './deployment-cache-isolation.util.ts'

describeDeploymentCacheIsolation(
  'test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-build-id.test.ts',
  'BUILD_ID'
)

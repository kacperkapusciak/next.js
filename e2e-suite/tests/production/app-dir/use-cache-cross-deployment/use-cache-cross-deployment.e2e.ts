// Ported from test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment.test.ts
import { describeDeploymentCacheIsolation } from './deployment-cache-isolation.util.ts'

describeDeploymentCacheIsolation(
  'test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment.test.ts',
  'NEXT_DEPLOYMENT_ID'
)

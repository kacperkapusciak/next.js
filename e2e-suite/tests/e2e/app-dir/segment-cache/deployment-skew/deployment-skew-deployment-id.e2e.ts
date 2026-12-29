// Ported from test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew-deployment-id.test.ts
import { registerDeploymentSkewTests } from './deployment-skew.util.ts'

registerDeploymentSkewTests({
  source: 'test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew-deployment-id.test.ts',
  title: 'with NEXT_DEPLOYMENT_ID',
  mode: 'DEPLOYMENT_ID',
})

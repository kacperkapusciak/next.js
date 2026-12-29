// Ported from test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew-build-id.test.ts
import { registerDeploymentSkewTests } from './deployment-skew.util.ts'

registerDeploymentSkewTests({
  source: 'test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew-build-id.test.ts',
  title: 'with BUILD_ID',
  mode: 'BUILD_ID',
})

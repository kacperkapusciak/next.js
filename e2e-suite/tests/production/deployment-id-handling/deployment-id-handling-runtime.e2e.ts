// Ported from test/production/deployment-id-handling/deployment-id-handling-runtime.test.ts
import { runDeploymentIdTests } from './deployment-id-handling.util.ts'

runDeploymentIdTests(
  'test/production/deployment-id-handling/deployment-id-handling-runtime.test.ts',
  'NEXT_DEPLOYMENT_ID',
  true
)

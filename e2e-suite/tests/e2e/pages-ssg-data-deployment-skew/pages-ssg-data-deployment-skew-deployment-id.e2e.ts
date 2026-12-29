// Ported from test/e2e/pages-ssg-data-deployment-skew/pages-ssg-data-deployment-skew-deployment-id.test.ts
import { registerProductionTests } from './pages-ssg-data-deployment-skew.util.ts'

registerProductionTests({
  source:
    'test/e2e/pages-ssg-data-deployment-skew/pages-ssg-data-deployment-skew-deployment-id.test.ts',
  name: 'with deployment id',
  NEXT_DEPLOYMENT_ID1: 'deployment-id-1',
  NEXT_DEPLOYMENT_ID2: 'deployment-id-2',
})

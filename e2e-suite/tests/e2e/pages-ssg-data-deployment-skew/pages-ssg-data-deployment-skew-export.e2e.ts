// Ported from test/e2e/pages-ssg-data-deployment-skew/pages-ssg-data-deployment-skew-export.test.ts
import { registerProductionTests } from './pages-ssg-data-deployment-skew.util.ts'

registerProductionTests({
  source: 'test/e2e/pages-ssg-data-deployment-skew/pages-ssg-data-deployment-skew-export.test.ts',
  name: 'with build id (output export)',
  OUTPUT_MODE: 'export',
})

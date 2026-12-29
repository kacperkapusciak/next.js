// Ported from test/production/app-dir/actions-tree-shaking/reexport/reexport-edge.test.ts
import { registerReexportTests } from './reexport.util.ts'

registerReexportTests({
  source: 'test/production/app-dir/actions-tree-shaking/reexport/reexport-edge.test.ts',
  isEdge: true,
})

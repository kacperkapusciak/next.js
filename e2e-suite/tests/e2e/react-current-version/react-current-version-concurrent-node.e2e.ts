// Ported from test/e2e/react-current-version/react-current-version-concurrent-node.test.ts
import { test } from '@e2e-dev/web'
import { describeConcurrentMode } from './react-current-version-concurrent.util.ts'

test.describe('react-current-version', () => {
  describeConcurrentMode(
    'test/e2e/react-current-version/react-current-version-concurrent-node.test.ts',
    'nodejs'
  )
})

// Ported from test/e2e/app-dir/metadata-streaming-cache-components/metadata-streaming-cache-components-custom-bots-parallel-route-metadata.test.ts
import { test } from '@e2e-dev/web'
import { isNextDev } from '../../../../support/next-app.ts'
import { runCustomBotTests } from './custom-bots.util.ts'

test.describe(
  'metadata streaming with a custom bot list (parallelRouteMetadata: true)',
  { skip: isNextDev && 'the source skips dev' },
  () => {
    runCustomBotTests(
      'test/e2e/app-dir/metadata-streaming-cache-components/metadata-streaming-cache-components-custom-bots-parallel-route-metadata.test.ts',
      true
    )
  }
)

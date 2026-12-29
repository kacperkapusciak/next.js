// Ported from test/e2e/i18n-support-base-path/i18n-support-base-path-locales.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { setupI18nBasePathFixture } from './i18n-base-path-fixture.util.ts'
import { runLocaleTests } from '../i18n-support/i18n-support.util.ts'

// Deploy mode exclusion: This suite starts an HTTP server on a local port and
// patches that port into next.config.js, which a deployment can't reach.
test.describe('i18n Support basePath', { skip: forceGate('!deploy') }, () => {
  const { ctx, start } = setupI18nBasePathFixture(
    'test/e2e/i18n-support-base-path/i18n-support-base-path-locales.test.ts'
  )
  test.beforeAll(start)

  // Share the production build across all locale tests. In dev the
  // independent groups run in separate files.
  runLocaleTests(ctx, ctx.isDev ? 'locale-selection' : undefined)
})

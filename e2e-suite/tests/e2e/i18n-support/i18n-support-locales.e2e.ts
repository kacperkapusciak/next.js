// Ported from test/e2e/i18n-support/i18n-support-locales.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { runLocaleTests, setupI18nFixture } from './i18n-support.util.ts'

// This fixture rewrites requests to an HTTP server on a local port.
test.describe('i18n Support', { skip: forceGate('!deploy') }, () => {
  const { ctx, start } = setupI18nFixture('test/e2e/i18n-support/i18n-support-locales.test.ts')
  test.beforeAll(start)
  // Share the production build across all locale tests. In dev the
  // independent groups run in separate files.
  runLocaleTests(ctx, ctx.isDev ? 'locale-selection' : undefined)
})

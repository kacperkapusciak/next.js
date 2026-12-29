// Ported from test/development/app-dir/turbopack-reexport-hmr/turbopack-reexport-hmr.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { elementText, expectText } from '../element.util.ts'

const forwardedV2 = `
export const value = 'forwarded-v2'
export const replacement = 'replacement-v2'
`

const namespaceV2 = `
export const member = 'namespace-v2'
export const replacement = 'namespace-replacement-v2'
`

test.describe('Turbopack re-export HMR', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/turbopack-reexport-hmr/turbopack-reexport-hmr.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('updates forwarded exports and namespace members without stale values', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    expect(await elementText(browser, '#forwarded')).toBe('forwarded-v1')
    expect(await elementText(browser, '#namespace')).toBe('namespace-v1')

    await next.patchFile('lib/source.js', forwardedV2)
    await expectText(browser, '#forwarded', 'forwarded-v2')

    await next.patchFile('lib/namespace-source.js', namespaceV2)
    await expectText(browser, '#namespace', 'namespace-v2')

    expect(await elementText(browser, '#forwarded')).not.toContain('stale')
    expect(await elementText(browser, '#namespace')).not.toContain('stale')
  })
})

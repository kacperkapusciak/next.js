// Ported from test/development/app-dir/hmr-iframe/hmr-iframe.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('hmr-iframe', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-iframe/hmr-iframe.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should do HMR when rendering two server component changes at the same time', async ({
    browser,
  }) => {
    await openPage(browser, next, '/page1')

    await expect(browser.frameLocator('iframe').locator('p')).toHaveText('content')

    const cliOutputLength = (await next.get<string>('cliOutput')).length

    await next.patchFile('app/page2/page.tsx', (content) =>
      content!.replace('content', 'content-new')
    )

    await overlay(browser).waitForNoRedbox()
    await expect(browser.frameLocator('iframe').locator('p')).toHaveText('content-new')

    const cliOutput = (await next.get<string>('cliOutput')).slice(cliOutputLength)
    expect(cliOutput).not.toContain('Error')
    expect(cliOutput).not.toContain('Could not find the module')

    await next.call('stop')
    await next.call('clean')
  })
})

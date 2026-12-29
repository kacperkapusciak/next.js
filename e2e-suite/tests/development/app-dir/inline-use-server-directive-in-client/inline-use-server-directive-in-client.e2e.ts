// Ported from test/development/app-dir/inline-use-server-directive-in-client/inline-use-server-directive-in-client.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('inline-use-server-directive-in-client', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/inline-use-server-directive-in-client/inline-use-server-directive-in-client.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('reports the inline "use server" error instead of a bogus "use client" placement error', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await overlay(browser).waitForRedbox()
    const source = await overlay(browser).getRedboxSource()

    expect(source).toContain(
      'It is not allowed to define inline "use server" annotated Server Actions in Client Components.'
    )
    expect(source).not.toContain('must be placed before other expressions')
  })
})

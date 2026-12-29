// Ported from test/development/app-dir/serialize-circular-error/serialize-circular-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'
import { elementText } from '../element.util.ts'

test.describe('serialize-circular-error', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/serialize-circular-error/serialize-circular-error.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should serialize the object from server component in console correctly', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await expectRedbox(
      browser,
      `
     {
       "description": "An error occurred but serializing the error message failed.",
       "environmentLabel": "Server",
       "label": "Runtime Error",
       "source": null,
       "stack": [],
     }
    `
    )
    const output = await next.get<string>('cliOutput')
    expect(output).toContain('Error: {"objA":{"other":{"a":"[Circular]"}},"objB":"[Circular]"}')
  })

  test('should serialize the object from client component in console correctly', async ({
    browser,
  }) => {
    await openPage(browser, next, '/client')

    // TODO: Format arbitrary messages in Redbox
    await expectRedbox(
      browser,
      `
     {
       "description": "[object Object]",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": null,
       "stack": [],
     }
    `
    )

    const bodyText = await elementText(browser, 'body')
    expect(bodyText).toContain('This page couldn\u2019t load')

    const output = await next.get<string>('cliOutput')
    expect(output).toContain('Error: {"objC":{"other":{"a":"[Circular]"}},"objD":"[Circular]"}')
  })
})

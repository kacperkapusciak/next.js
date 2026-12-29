// Ported from test/development/acceptance-app/server-components-layout-and-link-hooks.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

test.describe('Error Overlay for server components', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/server-components-layout-and-link-hooks.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('Next.js navigation client hooks called in Server Component', () => {
    test.each([['useSelectedLayoutSegment'], ['useSelectedLayoutSegments']])(
      'should show error when %s is called',
      async (hook: string, { browser }) => {
        await using sandbox = await createSandbox(
          browser,
          next,
          new Map([
            [
              'app/page.js',
              outdent`
              import { ${hook} } from 'next/navigation'
              export default function Page() {
                return "Hello world"
              }
            `,
            ],
          ])
        )
        const { session } = sandbox
        await session.waitForRedbox()
        // In webpack when the message too long it gets truncated with `  | ` with new lines.
        // So we need to check for the first part of the message.
        const normalizedSource = await session.getRedboxSource()
        expect(normalizedSource).toContain(
          `You're importing a module that depends on \`${hook}\` into a React Server Component module. This API is only available in Client Components. To fix, mark the file (or its parent) with the \`"use client"\` directive.`
        )
        expect(normalizedSource).toContain(`import { ${hook} } from 'next/navigation'`)
      }
    )
  })

  test.describe('Next.js link client hooks called in Server Component', () => {
    test.each([['useLinkStatus']])(
      'should show error when %s is called',
      async (hook: string, { browser }) => {
        await using sandbox = await createSandbox(
          browser,
          next,
          new Map([
            [
              'app/page.js',
              outdent`
              import { ${hook} } from 'next/link'
              export default function Page() {
                return "Hello world"
              }
            `,
            ],
          ])
        )
        const { session } = sandbox
        await session.waitForRedbox()
        // In webpack when the message too long it gets truncated with `  | ` with new lines.
        // So we need to check for the first part of the message.
        const normalizedSource = await session.getRedboxSource()
        expect(normalizedSource).toContain(
          `You're importing a module that depends on \`${hook}\` into a React Server Component module. This API is only available in Client Components. To fix, mark the file (or its parent) with the \`"use client"\` directive.`
        )
        expect(normalizedSource).toContain(`import { ${hook} } from 'next/link'`)
      }
    )
  })
})

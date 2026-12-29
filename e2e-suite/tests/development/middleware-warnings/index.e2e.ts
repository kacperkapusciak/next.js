// Ported from test/development/middleware-warnings/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

const middlewarePath = 'middleware.js'
const middlewareWarning = `A middleware can not alter response's body`

test.describe('middlewares', () => {
  const next = createNextApp({
    source: 'test/development/middleware-warnings/index.test.ts',
    setup: { files: fileRef('../acceptance/fixtures/default-template'), skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each([
    {
      title: 'returning response with literal string',
      code: outdent`
        export default function middleware() {
          return new Response('this is not allowed');
        }
      `,
    },
    {
      title: 'returning response with literal number',
      code: outdent`
        export default function middleware() {
          return new Response(10);
        }
      `,
    },
    {
      title: 'returning response with JSON.stringify',
      code: outdent`
        export default function middleware() {
          return new Response(JSON.stringify({ foo: 'this is not allowed' }));
        }
      `,
    },
    {
      title: 'populating response with a value',
      code: outdent`
        export default function middleware(request) {
          const body = JSON.stringify({ foo: 'this should not be allowed, but hard to detect with AST' })
          return new Response(body);
        }
      `,
    },
    {
      title: 'populating response with a function call',
      code: outdent`
        function buildBody() {
          return 'this should not be allowed, but hard to detect with AST'
        }
        export default function middleware(request) {
          return new Response(buildBody());
        }
      `,
    },
    {
      title: 'populating response with an async function call',
      code: outdent`
        export default async function middleware(request) {
          return new Response(await fetch('https://example.vercel.sh'));
        }
      `,
    },
  ])('does not warn when $title', async ({ code }, { browser }) => {
    await using _sandbox = await createSandbox(browser, next, new Map([[middlewarePath, code]]))
    expect(await next.get<string>('cliOutput')).not.toMatch(middlewareWarning)
  })

  test.each([
    {
      title: 'returning null reponse body',
      code: outdent`
        export default function middleware() {
          return new Response(null);
        }
      `,
    },
    {
      title: 'returning undefined response body',
      code: outdent`
        export default function middleware() {
          return new Response(undefined);
        }
      `,
    },
  ])('does not warn when $title', async ({ code }, { browser }) => {
    await using _sandbox = await createSandbox(browser, next, new Map([[middlewarePath, code]]))
    expect(await next.get<string>('cliOutput')).not.toMatch(middlewareWarning)
  })
})

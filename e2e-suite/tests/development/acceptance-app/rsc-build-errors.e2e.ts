// Ported from test/development/acceptance-app/rsc-build-errors.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectInlineSnapshot } from '../../../support/overlay.ts'
import { runRscBuildErrorsTests } from './rsc-build-errors.util.ts'

runRscBuildErrorsTests('test/development/acceptance-app/rsc-build-errors.test.ts', (next) => {
  test('should throw an error when getServerSideProps is used', async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      undefined,
      '/client-with-errors/get-server-side-props'
    )
    const { session } = sandbox
    const pageFile = 'app/client-with-errors/get-server-side-props/page.js'
    const content = await next.call<string>('readFile', pageFile)
    const uncomment = content.replace(
      '// export function getServerSideProps',
      'export function getServerSideProps'
    )
    await session.write(pageFile, uncomment)

    await session.waitForRedbox()
    expect(await session.getRedboxSource()).toContain(
      '"getServerSideProps" is not supported in app/'
    )
  })

  // TODO: investigate flakey test case
  test(
    'should throw an error when getStaticProps is used',
    { skip: 'TODO: investigate flakey test case' },
    async ({ browser }) => {
      await using sandbox = await createSandbox(
        browser,
        next,
        undefined,
        '/client-with-errors/get-static-props'
      )
      const { session } = sandbox
      const pageFile = 'app/client-with-errors/get-static-props/page.js'
      const content = await next.call<string>('readFile', pageFile)
      const uncomment = content.replace(
        '// export function getStaticProps',
        'export function getStaticProps'
      )
      await session.patch(pageFile, uncomment)
      await next.patchFile(pageFile, content)

      await session.waitForRedbox()
      expect(await session.getRedboxSource()).toContain('"getStaticProps" is not supported in app/')
    }
  )

  test('should throw an error when "use client" is on the top level but after other expressions', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(browser, next, undefined, '/swc/use-client')
    const { session } = sandbox
    const pageFile = 'app/swc/use-client/page.js'
    const content = await next.call<string>('readFile', pageFile)
    const uncomment = content.replace("// 'use client'", "'use client'")
    await session.write(pageFile, uncomment)

    await session.waitForRedbox()
    expect(await session.getRedboxSource()).toContain(
      'directive must be placed before other expressions'
    )
  })

  test('should throw an error when "Component" is imported in server components', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      undefined,
      '/server-with-errors/class-component'
    )
    const { session } = sandbox
    const pageFile = 'app/server-with-errors/class-component/page.js'
    const content = await next.call<string>('readFile', pageFile)
    const uncomment = content.replace(
      "// import { Component } from 'react'",
      "import { Component } from 'react'"
    )
    await session.write(pageFile, uncomment)

    await session.waitForRedbox()
    expect(await session.getRedboxSource()).toContain(
      `You’re importing a class component. It only works in a Client Component`
    )
  })

  test('should error for invalid undefined module retuning from next dynamic', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      undefined,
      '/client-with-errors/dynamic'
    )
    const { session } = sandbox
    const file = 'app/client-with-errors/dynamic/page.js'
    const content = await next.call<string>('readFile', file)
    await session.write(file, content.replace('() => <p>hello dynamic world</p>', 'undefined'))

    await session.waitForRedbox()
    expect(await session.getRedboxDescription()).toContain(
      `Element type is invalid. Received a promise that resolves to: undefined. Lazy element type must resolve to a class or function.`
    )
  })

  test('should throw an error when error file is a server component', async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      undefined,
      '/server-with-errors/error-file'
    )
    const { session } = sandbox
    // Remove "use client"
    await session.write(
      'app/server-with-errors/error-file/error.js',
      'export default function Error() {}'
    )

    await session.waitForRedbox()
    expect(await session.getRedboxSource()).toMatch(/must be a Client \n| Component/)
    if (isTurbopack) {
      await expectInlineSnapshot(
        await next.call<string>('normalizeTestDirContent', await session.getRedboxSource()),
        `
       "./app/server-with-errors/error-file/error.js (1:1)
       Error: app/server-with-errors/error-file/error.js must be a Client Component. Add the "use client" directive the top of the file to resolve this issue.
           Learn more: https://nextjs.org/docs/app/api-reference/directives/use-client
       > 1 | export default function Error() {}
           | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

       Ecmascript file had an error"
      `
      )
    } else {
      expect(await session.getRedboxSource()).toMatch(/Add the "use client"/)

      // TODO: investigate flakey snapshot due to spacing below
      // expect(next.normalizeTestDirContent(await session.getRedboxSource()))
      //   .toMatchInlineSnapshot(`
      //   "./app/server-with-errors/error-file/error.js
      //   Error:   x TEST_DIR/app/server-with-errors/error-file/error.js must be a Client
      //     | Component. Add the "use client" directive the top of the file to resolve this issue.
      //     | Learn more: https://nextjs.org/docs/app/api-reference/directives/use-client
      //     |
      //     |
      //      ,----
      //    1 | export default function Error() {}
      //      : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
      //      \`----

      //   Import trace for requested module:
      //   ./app/server-with-errors/error-file/error.js"
      // `)
    }
  })

  test('should throw an error when error file is a server component with empty error file', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      undefined,
      '/server-with-errors/error-file'
    )
    const { session } = sandbox
    // Empty file
    await session.write('app/server-with-errors/error-file/error.js', '')

    await session.waitForRedbox()
    expect(await session.getRedboxSource()).toMatch(/Add the "use client"/)

    // TODO: investigate flakey snapshot due to spacing below
    // expect(next.normalizeTestDirContent(await session.getRedboxSource()))
    //   .toMatchInlineSnapshot(n`
    //   "./app/server-with-errors/error-file/error.js
    //   ReactServerComponentsError:

    //   ./app/server-with-errors/error-file/error.js must be a Client Component. Add the "use client" directive the top of the file to resolve this issue.

    //      ,-[TEST_DIR/app/server-with-errors/error-file/error.js:1:1]
    //    1 |
    //      : ^
    //      \`----

    //   Import path:
    //   ./app/server-with-errors/error-file/error.js"
    // `)
  })
})

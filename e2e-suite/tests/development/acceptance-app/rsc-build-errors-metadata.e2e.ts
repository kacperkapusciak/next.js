// Ported from test/development/acceptance-app/rsc-build-errors-metadata.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createSandbox } from '../../../support/overlay.ts'
import { runRscBuildErrorsTests } from './rsc-build-errors.util.ts'

runRscBuildErrorsTests(
  'test/development/acceptance-app/rsc-build-errors-metadata.test.ts',
  (next) => {
    test('should throw an error when metadata export is used in client components', async ({
      browser,
    }) => {
      await using sandbox = await createSandbox(
        browser,
        next,
        undefined,
        '/client-with-errors/metadata-export'
      )
      const { session } = sandbox
      const pageFile = 'app/client-with-errors/metadata-export/page.js'
      const content = await next.call<string>('readFile', pageFile)

      // Add `metadata` error
      let uncomment = content.replace('// export const metadata', 'export const metadata')
      await session.write(pageFile, uncomment)
      await session.waitForRedbox()
      expect(await session.getRedboxSource()).toContain(
        'You are attempting to export "metadata" from a component marked with "use client", which is disallowed.'
      )

      // Restore file
      await session.patch(pageFile, content)
      await session.waitForNoRedbox()

      // Add `generateMetadata` error
      uncomment = content.replace(
        '// export async function generateMetadata',
        'export async function generateMetadata'
      )
      await session.write(pageFile, uncomment)
      await session.waitForRedbox()
      expect(await session.getRedboxSource()).toContain(
        'You are attempting to export "generateMetadata" from a component marked with "use client", which is disallowed.'
      )

      // Fix the error again to test error overlay works with hmr rebuild
      await session.patch(pageFile, content)
      await session.waitForNoRedbox()
    })

    test('should throw an error when metadata exports are used together in server components', async ({
      browser,
    }) => {
      await using sandbox = await createSandbox(
        browser,
        next,
        undefined,
        '/server-with-errors/metadata-export'
      )
      const { session } = sandbox
      const pageFile = 'app/server-with-errors/metadata-export/page.js'
      const content = await next.call<string>('readFile', pageFile)
      const uncomment = content.replace(
        '// export async function generateMetadata',
        'export async function generateMetadata'
      )

      await session.write(pageFile, uncomment)
      await session.waitForRedbox()
      expect(await session.getRedboxSource()).toContain(
        '"metadata" and "generateMetadata" cannot be exported at the same time, please keep one of them.'
      )
    })

    test('should freeze parent resolved metadata to avoid mutating in generateMetadata', async ({
      browser,
    }) => {
      const pagePath = 'app/metadata/mutate/page.js'
      const content = outdent`
      export default function page(props) {
        return <p>mutate</p>
      }

      export async function generateMetadata(props, parent) {
        const parentMetadata = await parent
        parentMetadata.x = 1
        return {
          ...parentMetadata,
        }
      }
    `

      await using sandbox = await createSandbox(browser, next, undefined, '/metadata/mutate')
      const { session } = sandbox
      await session.write(pagePath, content)

      await session.waitForRedbox()

      expect(await session.getRedboxDescription()).toContain(
        'Cannot add property x, object is not extensible'
      )
    })
  }
)

// Ported from test/development/acceptance-app/ReactRefreshLogBox-scss.test.ts
import { test } from '@e2e-dev/web'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox, expectInlineSnapshot } from '../../../support/overlay.ts'

// The source has no saved snapshots for these tests.
// TODO: figure out why snapshots mismatch on GitHub actions
// specifically but work in docker and locally
test.describe(
  'ReactRefreshLogBox scss app',
  { skip: 'TODO: snapshots mismatch on GitHub actions' },
  () => {
    const next = createNextApp({
      source: 'test/development/acceptance-app/ReactRefreshLogBox-scss.test.ts',
      setup: {
        files: fileRef('fixtures/default-template'),
        dependencies: {
          sass: 'latest',
        },
        skipStart: true,
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('scss syntax errors', async ({ browser }) => {
      await using sandbox = await createSandbox(browser, next)
      const { session } = sandbox

      await session.write('index.module.scss', `.button { font-size: 5px; }`)
      await session.patch(
        'index.js',
        outdent`
        import './index.module.scss';
        export default () => {
          return (
            <div>
              <p>Hello World</p>
            </div>
          )
        }
      `
      )

      await session.waitForNoRedbox()

      // Syntax error
      await session.patch('index.module.scss', `.button { font-size: :5px; }`)
      await session.waitForRedbox()
      const source = await session.getRedboxSource()
      await expectInlineSnapshot(source, '')

      // Fix syntax error
      await session.patch('index.module.scss', `.button { font-size: 5px; }`)
      await session.waitForNoRedbox()
    })

    test('scss module pure selector error', async ({ browser }) => {
      await using sandbox = await createSandbox(browser, next)
      const { session } = sandbox

      await session.write('index.module.scss', `.button { font-size: 5px; }`)
      await session.patch(
        'index.js',
        outdent`
        import './index.module.scss';
        export default () => {
          return (
            <div>
              <p>Hello World</p>
            </div>
          )
        }
      `
      )

      // Checks for selectors that can't be prefixed.
      // Selector "button" is not pure (pure selectors must contain at least one local class or id)
      await session.patch('index.module.scss', `button { font-size: 5px; }`)
      await session.waitForRedbox()
      const source2 = await session.getRedboxSource()
      await expectInlineSnapshot(source2, '')
    })
  }
)

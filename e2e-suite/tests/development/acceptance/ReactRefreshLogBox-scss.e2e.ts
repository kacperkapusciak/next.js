// Ported from test/development/acceptance/ReactRefreshLogBox-scss.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox, expectInlineSnapshot } from '../../../support/overlay.ts'

// TODO: figure out why snapshots mismatch on GitHub actions
// specifically but work in docker and locally
test.describe('ReactRefreshLogBox scss', { skip: 'snapshots mismatch on GitHub Actions' }, () => {
  const next = createNextApp({
    source: 'test/development/acceptance/ReactRefreshLogBox-scss.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
      dependencies: {
        sass: 'latest',
      },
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
      `
        import './index.module.scss';
        export default () => {
          return (
            <div>
              <p>lol</p>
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
    // The source calls `toMatchSnapshot()`, but the repo has no stored snapshot for it.
    await expectInlineSnapshot(source, '')
  })

  test('scss module pure selector error', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.write('index.module.scss', `.button { font-size: 5px; }`)
    await session.patch(
      'index.js',
      `
        import './index.module.scss';
        export default () => {
          return (
            <div>
              <p>lol</p>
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
})

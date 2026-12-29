import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { innerText } from '../../../support/page.ts'
import { waitForElement } from '../browser-wrapper.util.ts'
import { retry } from '../element-reads.util.ts'

function makeIndexPage(runtime: string) {
  return `import ReactDOM from 'react-dom'
import Image from 'next/image'

export default function Index() {
  if (typeof window !== 'undefined') {
    window.didHydrate = true
  }
  console.log('__render__')
  return (
    <div>
      <p id="react-dom-version">{ReactDOM.version}</p>
      <Image
        id="priority-image"
        priority
        src="/noop.png"
        width={300}
        height={400}
      />
    </div>
  )
}

export const config = {
  runtime: ${JSON.stringify(runtime)}
}
`
}

export function describeConcurrentMode(source: string, runtime: 'experimental-edge' | 'nodejs') {
  test.describe(`Concurrent mode in the ${runtime} runtime`, () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('app'),
        overrideFiles: {
          'pages/index.js': makeIndexPage(runtime),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render = async (path: string) => (await fetch(next.url + path)).text()

    test('flushes styled-jsx styles as the page renders', async ({ browser }) => {
      const html = await render('/use-flush-effect/styled-jsx')
      const stylesOccurrence = html.match(/color:(\s)*(?:blue|#00f)/g) || []
      expect(stylesOccurrence.length).toBe(1)

      await openPage(browser, next, '/use-flush-effect/styled-jsx')
      await retry(async () => {
        await waitForElement(browser, 'style#__jsx-900f996af369fc74', { state: 'attached' })
        const text = await innerText(browser, 'style#__jsx-900f996af369fc74')
        expect(text).toMatch(/(?:blue|#00f)/)
      })
      await retry(async () => {
        await waitForElement(browser, 'style#__jsx-8b0811664c4e575e', { state: 'attached' })
        const text = await innerText(browser, 'style#__jsx-8b0811664c4e575e')
        expect(text).toMatch(/red/)
      })
    })

    test.describe('<RouteAnnouncer />', () => {
      test('should not have the initial route announced', async ({ browser }) => {
        await openPage(browser, next, '/')
        await waitForElement(browser, '#__next-route-announcer__', { state: 'attached' })
        const title = await innerText(browser, '#__next-route-announcer__')

        expect(title).toBe('')
      })
    })

    test('should not have invalid config warning', async () => {
      await render('/')
      expect(await next.get<string>('cliOutput')).not.toContain('not exist in this version')
    })
  })
}

// Ported from test/e2e/next-image-new/image-from-node-modules/image-from-node-modules.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { readAttribute } from '../../element-reads.util.ts'

test.describe('Image Component from node_modules', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/image-from-node-modules/image-from-node-modules.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should apply image config for node_modules', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await readAttribute(browser, '#image-from-node-modules', 'src')
    expect(src).toMatch('i.imgur.com')

    const srcset = await readAttribute(browser, '#image-from-node-modules', 'srcset')
    expect(srcset).toMatch('1234')
  })

  test('renders an external image during server-side rendering', async () => {
    const response = await fetch(next.url + '/ssr')
    expect(response.status).toBe(200)
    const html = await response.text()
    expect(html).toContain('id="ssr-image-from-node-modules"')
    expect(html).toContain('w=1234')
  })

  test('should warn when using images.domains config', async () => {
    expect(await next.get<string>('cliOutput')).toContain(
      '`images.domains` is deprecated in favor of `images.remotePatterns`. Please update next.config.js to protect your application from malicious users.'
    )
  })
})

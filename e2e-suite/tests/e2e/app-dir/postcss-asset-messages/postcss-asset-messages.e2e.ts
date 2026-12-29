// Ported from test/e2e/app-dir/postcss-asset-messages/postcss-asset-messages.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

test.describe('postcss-asset-messages', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/postcss-asset-messages/postcss-asset-messages.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function fetchAsset(name: string) {
    const query = await next.call<string>('getDeploymentIdQuery')
    const response = await fetch(`${next.url}/_next/static/media/${name}${query}`)
    expect(response.status).toBe(200)
    return Buffer.from(await response.arrayBuffer())
  }

  test('emits files from PostCSS asset messages', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('p').first().waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, 'p', 'color')).toBe('rgb(1, 2, 3)')
    expect((await fetchAsset('postcss-text.txt')).toString()).toBe('postcss-text-content')
    expect([...(await fetchAsset('postcss-binary.bin'))]).toEqual([0, 255, 128, 10])
  })

  // Manifest inspection requires a local production build; the asset requests also run on deploy.
  test(
    'excludes emitted files from the immutable manifest',
    { skip: forceGate('turbopack && !dev && !deploy') },
    async () => {
      const hashes = JSON.parse(
        await next.call<string>('readFile', `${next.distDir}/immutable-static-hashes.json`)
      )
      const paths = Object.keys(hashes)
      expect(paths.length).toBeGreaterThan(0)
      expect(paths.every((path) => path.startsWith('static/immutable/'))).toBe(true)
      expect(hashes['static/media/postcss-text.txt']).toBeUndefined()
      expect(hashes['static/media/postcss-binary.bin']).toBeUndefined()
    }
  )
})

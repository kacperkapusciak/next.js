// Ported from test/e2e/app-dir/webpack-loader-emit-file/webpack-loader-emit-file.test.ts
// Sandbox: fresh
import { readdir } from 'node:fs/promises'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate, forceGateLazy } from '../../../../support/gate.ts'
import {
  createNextApp,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

async function render$(next: NextApp, pathname: string) {
  return cheerio.load(await (await fetch(next.url + pathname)).text())
}

// Edge Runtime is not supported with Cache Components, and the edge compiler's
// emitted files are part of what this suite covers.
test.describe('webpack-loader-emit-file', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/webpack-loader-emit-file/webpack-loader-emit-file.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  test.beforeEach(() => forceGateLazy(next, '!cacheComponents'))

  async function fetchAsset(name: string) {
    const response = await fetch(
      next.url + `/_next/static/media/${name}${await next.call<string>('getDeploymentIdQuery')}`
    )
    expect(response.status).toBe(200)
    return Buffer.from(await response.arrayBuffer())
  }

  test('emits text and binary assets from server and browser modules', async ({ browser }) => {
    await openPage(browser, next, '/')
    for (const name of ['server', 'client']) {
      await expect(browser.locator(`#${name}-asset`)).toHaveText(`/_next/static/media/${name}.txt`)
      expect((await fetchAsset(`${name}.txt`)).toString()).toBe(`${name}-before\n`)
      expect([...(await fetchAsset(`${name}.bin`))]).toEqual([0, 255, 128, 10])
      expect((await fetchAsset(`${name}.chain`)).toString()).toBe('chain-content')
    }
  })

  test('emits assets from pitch functions and CSS transforms', async ({ browser }) => {
    const $ = await render$(next, '/')
    expect($('#pitch-asset').text()).toBe('/_next/static/media/pitch.txt')
    expect((await fetchAsset('pitch.txt')).toString()).toBe('pitch-content')
    expect((await fetchAsset('css.txt')).toString()).toBe('css-emitted-content')
    expect((await fetchAsset('url-sidecar.txt')).toString()).toBe('sidecar-url')
    await openPage(browser, next, '/')
    expect(await browser.evaluate(() => getComputedStyle(document.body).color)).toBe('rgb(1, 2, 3)')
  })

  test('emits public assets from the edge compiler', async () => {
    const response = await fetch(next.url + '/edge')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      asset: '/_next/static/media/edge.txt',
      mapped: 'mapped-files',
    })
    expect((await fetchAsset('edge.txt')).toString()).toBe('edge-before\n')
    expect([...(await fetchAsset('edge.bin'))]).toEqual([0, 255, 128, 10])
  })

  test('preserves assets emitted by each matching rule', async () => {
    await next.call<string>('render', '/')
    expect((await fetchAsset('server.txt')).toString()).toBe('server-before\n')
    expect((await fetchAsset('server-extra.txt')).toString()).toBe('extra-rule-content')
    expect((await fetchAsset('server.overwrite')).toString()).toBe('last-rule')
  })

  test('emits files from modules loaded with importModule', async () => {
    const $ = await render$(next, '/')
    expect($('#imported-value').text()).toBe('imported-value')
    expect((await fetchAsset('imported-sidecar.txt')).toString()).toBe('sidecar-imported')
  })

  test('retains emissions through JSON, asset, and WebAssembly module types', async () => {
    const $ = await render$(next, '/')
    const values = JSON.parse($('#non-js-values').text())
    expect(values.json).toEqual({ value: 'json-payload' })
    // An empty WebAssembly module has no exports; webpack treats the file as a resource here.
    expect(values.wasm).toEqual(isTurbopack ? [] : ['default'])
    for (const kind of ['json', 'asset', 'wasm']) {
      expect((await fetchAsset(`${kind}-sidecar.txt`)).toString()).toBe(`sidecar-${kind}`)
    }
    const response = await fetch(
      next.url + values.asset + (await next.call<string>('getAssetQuery'))
    )
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('non-js-payload\n')
  })

  test('writes query-suffixed asset names to their unsuffixed output path', async () => {
    await next.call<string>('render', '/')
    for (const query of ['?version=1', '?version=2']) {
      const response = await fetch(
        next.url +
          `/_next/static/media/query.txt${query}${await next.call<string>('getDeploymentIdQuery', true)}`
      )
      expect(response.status).toBe(200)
      expect(await response.text()).toBe('query-content')
    }
    if (!isNextDev && !isNextDeploy) {
      const tracePath = path.join(next.distDir, 'server/app/page.js.nft.json')
      const trace = JSON.parse(await next.call<string>('readFile', tracePath)) as {
        files: string[]
      }
      expect(trace.files.filter((file) => file.includes('?'))).toEqual([])
      // Turbopack rebases static/ emissions to the client root and omits them
      // from server traces; webpack traces them as auxiliary files and must
      // record the unsuffixed disk path.
      expect(trace.files.filter((file) => file.includes('query.txt'))).toEqual(
        isTurbopack ? [] : ['../../static/media/query.txt']
      )
    }
  })

  test('keeps emitted files from a module marked side-effect-free', async () => {
    const $ = await render$(next, '/')
    expect($('#pure-value').text()).toBe('pure-value')
    expect((await fetchAsset('pure.txt')).toString()).toBe('retained-after-tree-shaking')
    if (isNextDev || isNextDeploy) return
    const chunkDir = path.join(next.distDir, 'server/chunks')
    const files = await readdir(path.join(next.testDir, chunkDir), {
      recursive: true,
    })
    const code = await Promise.all(
      files
        .filter((file) => file.endsWith('.js'))
        .map((file) => next.call<string>('readFile', path.join(chunkDir, file)))
    )
    expect(code.join('\n')).not.toContain('unused-export-marker')
    expect(code.join('\n')).not.toContain('unused-loader-runtime-marker')
  })

  test('does not build skipped dependencies solely for loader emissions in Turbopack', async () => {
    const $ = await render$(next, '/')
    expect($('#transitive-value').text()).toBe('transitive-value')
    const response = await fetch(
      next.url +
        `/_next/static/media/transitive-sidecar.txt${await next.call<string>('getDeploymentIdQuery')}`
    )
    expect(response.status).toBe(isTurbopack ? 404 : 200)
    if (!isTurbopack) {
      expect(await response.text()).toBe('sidecar-transitive')
    }
  })

  // A deployed fixture has no host filesystem to inspect; the fetch assertions above still run.
  test(
    'places server-only assets relative to the server output directory',
    { skip: forceGate('!deploy') },
    async () => {
      await next.call<string>('render', '/')
      expect(
        await next.call<string>(
          'readFile',
          `${next.distDir}/server/${isNextDev ? '' : 'chunks/'}loader-output/server.txt`
        )
      ).toBe('server-before\n')
    }
  )

  test('updates emitted assets after editing the source', { skip: forceGate('dev') }, async () => {
    await next.call<string>('render', '/')
    for (const name of ['server', 'client']) {
      const file = `fixtures/${name}.emit`
      await next.patchFile(file, `${name}-after\n`, async () => {
        await expect(async () => {
          await next.call<string>('render', '/')
          expect((await fetchAsset(`${name}.txt`)).toString()).toBe(`${name}-after\n`)
        }).toPass({ timeout: 3_000 })
      })
    }
  })
})

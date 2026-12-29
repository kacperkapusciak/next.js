import { readFile } from 'node:fs/promises'
import type { Server } from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { promisify } from 'node:util'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { gate } from '../../../../support/gate.ts'
import {
  createNextApp,
  fileRef,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay } from '../../../../support/overlay.ts'
import { elementText } from '../../../development/app-dir/element.util.ts'
import { readAttribute, retry } from '../../element-reads.util.ts'

// From the repo root: this suite's own packages bring a newer `glob` without callbacks.
const requireFromRoot = createRequire(new URL('../../../../../package.json', import.meta.url))
const glob = promisify(requireFromRoot('glob')) as (
  pattern: string,
  options: { cwd: string; nodir: boolean }
) => Promise<string[]>

const { findPort, startStaticServer, stopApp } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

export const expectedWhenTrailingSlashTrue = [
  '404.html',
  '404/index.html',
  '__next.__PAGE__.txt',
  '__next._full.txt',
  '__next._head.txt',
  '__next._index.txt',
  '__next._tree.txt',
  // Turbopack and plain next.js have different hash output for the file name
  // Turbopack will output favicon in the _next/static/media folder
  ...(isTurbopack
    ? [expect.stringMatching(/_next\/static\/(immutable\/)?media\/favicon\.[0-9a-z_-]+\.ico/)]
    : []),
  expect.stringMatching(/_next\/static\/(immutable\/)?media\/test\.[0-9a-z_-]+\.png/),
  expect.stringMatching(/_next\/static\/[A-Za-z0-9_-]+\/_buildManifest.js/),
  expect.stringMatching(/_next\/static\/[A-Za-z0-9_-]+\/_ssgManifest.js/),
  '_not-found/__next._full.txt',
  '_not-found/__next._head.txt',
  '_not-found/__next._index.txt',
  '_not-found/__next._not-found.__PAGE__.txt',
  '_not-found/__next._not-found.txt',
  '_not-found/__next._tree.txt',
  '_not-found/index.html',
  '_not-found/index.txt',
  'another/__next._full.txt',
  'another/__next._head.txt',
  'another/__next._index.txt',
  'another/__next._tree.txt',
  'another/__next.another.__PAGE__.txt',
  'another/__next.another.txt',
  'another/first/__next._full.txt',
  'another/first/__next._head.txt',
  'another/first/__next._index.txt',
  'another/first/__next._tree.txt',
  'another/first/__next.another.$d$slug.__PAGE__.txt',
  'another/first/__next.another.$d$slug.txt',
  'another/first/__next.another.txt',
  'another/first/index.html',
  'another/first/index.txt',
  'another/index.html',
  'another/index.txt',
  'another/second/__next._full.txt',
  'another/second/__next._head.txt',
  'another/second/__next._index.txt',
  'another/second/__next._tree.txt',
  'another/second/__next.another.$d$slug.__PAGE__.txt',
  'another/second/__next.another.$d$slug.txt',
  'another/second/__next.another.txt',
  'another/second/index.html',
  'another/second/index.txt',
  'api/json',
  'api/txt',
  'client/__next._full.txt',
  'client/__next._head.txt',
  'client/__next._index.txt',
  'client/__next._tree.txt',
  'client/__next.client.__PAGE__.txt',
  'client/__next.client.txt',
  'client/index.html',
  'client/index.txt',
  'favicon.ico',
  'image-import/__next._full.txt',
  'image-import/__next._head.txt',
  'image-import/__next._index.txt',
  'image-import/__next._tree.txt',
  'image-import/__next.image-import.__PAGE__.txt',
  'image-import/__next.image-import.txt',
  'image-import/index.html',
  'image-import/index.txt',
  'index.html',
  'index.txt',
  'robots.txt',
]

const expectedWhenTrailingSlashFalse = [
  '404.html',
  '__next.__PAGE__.txt',
  '__next._full.txt',
  '__next._head.txt',
  '__next._index.txt',
  '__next._tree.txt',
  // Turbopack will output favicon in the _next/static/media folder
  ...(isTurbopack
    ? [expect.stringMatching(/_next\/static\/(immutable\/)?media\/favicon\.[0-9a-z_-]+\.ico/)]
    : []),
  expect.stringMatching(/_next\/static\/(immutable\/)?media\/test\.[0-9a-z_-]+\.png/),
  expect.stringMatching(/_next\/static\/[A-Za-z0-9_-]+\/_buildManifest.js/),
  expect.stringMatching(/_next\/static\/[A-Za-z0-9_-]+\/_ssgManifest.js/),
  '_not-found.html',
  '_not-found.txt',
  '_not-found/__next._full.txt',
  '_not-found/__next._head.txt',
  '_not-found/__next._index.txt',
  '_not-found/__next._not-found.__PAGE__.txt',
  '_not-found/__next._not-found.txt',
  '_not-found/__next._tree.txt',
  'another.html',
  'another.txt',
  'another/__next._full.txt',
  'another/__next._head.txt',
  'another/__next._index.txt',
  'another/__next._tree.txt',
  'another/__next.another.__PAGE__.txt',
  'another/__next.another.txt',
  'another/first.html',
  'another/first.txt',
  'another/first/__next._full.txt',
  'another/first/__next._head.txt',
  'another/first/__next._index.txt',
  'another/first/__next._tree.txt',
  'another/first/__next.another.$d$slug.__PAGE__.txt',
  'another/first/__next.another.$d$slug.txt',
  'another/first/__next.another.txt',
  'another/second.html',
  'another/second.txt',
  'another/second/__next._full.txt',
  'another/second/__next._head.txt',
  'another/second/__next._index.txt',
  'another/second/__next._tree.txt',
  'another/second/__next.another.$d$slug.__PAGE__.txt',
  'another/second/__next.another.$d$slug.txt',
  'another/second/__next.another.txt',
  'api/json',
  'api/txt',
  'client.html',
  'client.txt',
  'client/__next._full.txt',
  'client/__next._head.txt',
  'client/__next._index.txt',
  'client/__next._tree.txt',
  'client/__next.client.__PAGE__.txt',
  'client/__next.client.txt',
  'favicon.ico',
  'image-import.html',
  'image-import.txt',
  'image-import/__next._full.txt',
  'image-import/__next._head.txt',
  'image-import/__next._index.txt',
  'image-import/__next._tree.txt',
  'image-import/__next.image-import.__PAGE__.txt',
  'image-import/__next.image-import.txt',
  'index.html',
  'index.txt',
  'robots.txt',
]

export async function getFiles(cwd: string) {
  return (await glob('**/*', { cwd, nodir: true }))
    .filter(
      (f) =>
        !f.startsWith('_next/static/chunks/') &&
        !f.startsWith('_next/static/development/') &&
        !f.startsWith('_next/static/webpack/') &&
        !f.startsWith('_next/static/immutable/chunks/') &&
        !f.startsWith('_next/static/immutable/development/') &&
        !f.startsWith('_next/static/immutable/webpack/')
    )
    .sort()
}

/** The files in `list` this build writes: `__next._full.txt` needs Cache Components. */
export async function expectedFiles(next: NextApp, list: typeof expectedWhenTrailingSlashTrue) {
  const cacheComponents = await gate(next, 'cacheComponents')
  return list.filter(
    (file) => cacheComponents || typeof file !== 'string' || !file.endsWith('__next._full.txt')
  )
}

export function runTests({
  source,
  trailingSlash = true,
  dynamicPage,
  dynamicParams,
  dynamicApiRoute,
  generateStaticParamsOpt,
  expectedErrMsg,
}: {
  source: string
  trailingSlash?: boolean
  dynamicPage?: string
  dynamicParams?: string
  dynamicApiRoute?: string
  generateStaticParamsOpt?:
    | 'set noop'
    | 'set client'
    | 'set empty'
    | 'set invalid entry'
    | 'set mixed params'
    | 'set non-array'
    | 'set wrong param'
  expectedErrMsg?: string
}) {
  const next = createNextApp({
    source,
    setup: { files: fileRef('..'), skipStart: true, disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())

  test.beforeAll(async () => {
    if (trailingSlash !== undefined) {
      await next.patchFile('next.config.js', (content) =>
        content!.replace('trailingSlash: true,', `trailingSlash: ${trailingSlash},`)
      )
    }

    if (dynamicPage !== undefined) {
      await next.patchFile('app/another/[slug]/page.js', (content) =>
        content!.replace(
          `export const dynamic = 'force-static'`,
          dynamicPage === 'undefined' ? '' : `export const dynamic = ${dynamicPage}`
        )
      )
    }

    if (dynamicApiRoute !== undefined) {
      await next.patchFile('app/api/json/route.js', (content) =>
        content!.replace(
          `export const dynamic = 'force-static'`,
          `export const dynamic = ${dynamicApiRoute}`
        )
      )
    }

    if (dynamicParams !== undefined) {
      await next.patchFile(
        'app/another/[slug]/page.js',
        (content) => `export const dynamicParams = ${dynamicParams}\n` + content
      )
    }

    if (generateStaticParamsOpt === 'set noop') {
      await next.patchFile('app/another/[slug]/page.js', (content) =>
        content!.replace('export function generateStaticParams', 'function noop')
      )
    } else if (generateStaticParamsOpt === 'set client') {
      await next.patchFile('app/another/[slug]/page.js', (content) => '"use client"\n' + content)
    } else if (generateStaticParamsOpt === 'set non-array') {
      await next.patchFile('app/another/[slug]/page.js', (content) =>
        content!.replace(
          `return [{ slug: 'first' }, { slug: 'second' }]`,
          `return { slug: 'first' }`
        )
      )
    } else if (generateStaticParamsOpt === 'set invalid entry') {
      await next.patchFile('app/another/[slug]/page.js', (content) =>
        content!.replace(`return [{ slug: 'first' }, { slug: 'second' }]`, `return [null]`)
      )
    } else if (generateStaticParamsOpt === 'set empty') {
      await next.patchFile('app/another/[slug]/page.js', (content) =>
        content!.replace(`return [{ slug: 'first' }, { slug: 'second' }]`, 'return []')
      )
    } else if (generateStaticParamsOpt === 'set wrong param') {
      await next.patchFile('app/another/[slug]/page.js', (content) =>
        content!.replace(
          `return [{ slug: 'first' }, { slug: 'second' }]`,
          `return [{ id: 'first' }]`
        )
      )
    } else if (generateStaticParamsOpt === 'set mixed params') {
      await next.patchFile('app/another/[slug]/page.js', (content) =>
        content!.replace(
          `return [{ slug: 'first' }, { slug: 'second' }]`,
          `return [{ slug: 'first' }, { id: 'second' }]`
        )
      )
    }
  })

  let baseUrl: string
  let app: Server | undefined
  test.beforeAll(async () => {
    if (isNextDev) {
      await next.call('start')
      baseUrl = next.url
    } else {
      await next.call('build')

      const port = await findPort()
      app = await startStaticServer(path.join(next.testDir, 'out'), undefined, port)
      baseUrl = `http://localhost:${port}`
    }
  })
  test.afterAll(async () => {
    await stopApp(app)
    await next.stop()
  })

  test('should work', async ({ browser }) => {
    if (expectedErrMsg) {
      if (isNextDev) {
        const url = dynamicPage ? '/another/first' : '/api/json'
        await openPage(browser, next, url, { baseUrl })
        await overlay(browser).waitForRedbox()
        const header = await overlay(browser).getRedboxHeader()
        const redboxSource = await overlay(browser).getRedboxSource()
        expect(`${header}\n${redboxSource}`).toContain(expectedErrMsg)
      } else {
        await retry(async () => expect(await next.get<string>('cliOutput')).toMatch(/error/i))
      }
      expect(await next.get<string>('cliOutput')).toContain(expectedErrMsg)
    } else {
      const a = (n: number) => `li:nth-child(${n}) a`
      await openPage(browser, next, '/', { baseUrl })
      await retry(async () => expect(await elementText(browser, 'h1')).toContain('Home'))
      expect(await elementText(browser, a(1))).toBe('another no trailingslash')
      await browser.locator(a(1)).first().click({ timeout: 5_000 })

      await retry(async () => expect(await elementText(browser, 'h1')).toContain('Another'))
      expect(await elementText(browser, a(1))).toBe('Visit the home page')
      await browser.locator(a(1)).first().click({ timeout: 5_000 })

      await retry(async () => expect(await elementText(browser, 'h1')).toContain('Home'))
      expect(await elementText(browser, a(2))).toBe('another has trailingslash')
      await browser.locator(a(2)).first().click({ timeout: 5_000 })

      await retry(async () => expect(await elementText(browser, 'h1')).toContain('Another'))
      expect(await elementText(browser, a(1))).toBe('Visit the home page')
      await browser.locator(a(1)).first().click({ timeout: 5_000 })

      await retry(async () => expect(await elementText(browser, 'h1')).toContain('Home'))
      expect(await elementText(browser, a(3))).toBe('another first page')
      await browser.locator(a(3)).first().click({ timeout: 5_000 })
      await retry(async () => expect(await elementText(browser, 'h1')).toContain('first'))
      expect(await elementText(browser, a(1))).toBe('Visit another page')
      await browser.locator(a(1)).first().click({ timeout: 5_000 })

      await retry(async () => expect(await elementText(browser, 'h1')).toContain('Another'))
      expect(await elementText(browser, a(4))).toBe('another second page')
      await browser.locator(a(4)).first().click({ timeout: 5_000 })

      await retry(async () => expect(await elementText(browser, 'h1')).toContain('second'))
      expect(await elementText(browser, a(1))).toBe('Visit another page')
      await browser.locator(a(1)).first().click({ timeout: 5_000 })

      await retry(async () => expect(await elementText(browser, 'h1')).toContain('Another'))
      expect(await elementText(browser, a(5))).toBe('image import page')
      await browser.locator(a(5)).first().click({ timeout: 5_000 })

      await retry(async () => expect(await elementText(browser, 'h1')).toContain('Image Import'))
      expect(await elementText(browser, a(2))).toBe('View the image')
      expect(await readAttribute(browser, a(2), 'href')).toMatch(/\/test\.(.*)\.png/)
      const res1 = await fetch(baseUrl + '/api/json')
      expect(res1.status).toBe(200)
      expect(await res1.json()).toEqual({ answer: 42 })

      const res2 = await fetch(baseUrl + '/api/txt')
      expect(res2.status).toBe(200)
      expect(await res2.text()).toEqual('this is plain text')

      if (!isNextDev) {
        const outputDir = path.join(next.testDir, 'out')
        const expected = await expectedFiles(
          next,
          trailingSlash ? expectedWhenTrailingSlashTrue : expectedWhenTrailingSlashFalse
        )
        const actualFiles = await getFiles(outputDir)
        expect(actualFiles).toEqual(expect.arrayContaining(expected))
        expect(actualFiles).toHaveLength(expected.length)
        const html404 = await readFile(path.join(outputDir, '404.html'), 'utf8')
        expect(html404).toContain('<h1>My custom not found page</h1>')
      }
    }
  })
}

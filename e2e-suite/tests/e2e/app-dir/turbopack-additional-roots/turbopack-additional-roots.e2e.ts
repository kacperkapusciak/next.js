// Ported from test/e2e/app-dir/turbopack-additional-roots/turbopack-additional-roots.test.ts
// Sandbox: fresh
import { execFile, type ChildProcess } from 'node:child_process'
import crypto from 'node:crypto'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import type { NextAdapter } from 'next'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, loadRepoHelper } from '../../../../support/overlay.ts'
import { element } from '../element.util.ts'

const { fetchViaHTTP, findPort, initNextServerScript, killApp } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
const isNextStart = forceGate('start') === false

const readJson = async (file: string) => JSON.parse(await fs.readFile(file, 'utf8'))
const remove = (file: string) => fs.rm(file, { recursive: true, force: true })

// Non-adapter deploys do not exercise Next.js' adapter asset contract.
test.describe(
  'turbopack additional roots',
  { skip: forceGate('turbopack && (!deploy || adapter)') },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/turbopack-additional-roots/turbopack-additional-roots.test.ts',
      setup: {
        subDir: 'project',
        packageJson: {
          scripts: {
            prebuild: 'node prepare-deploy-additional-root.mjs',
          },
        },
        env: {
          ...(isNextStart && { NEXT_TEST_CAPTURE_ADAPTER: '1' }),
        },
        skipStart: true,
      },
    })

    let externalRoot: string | undefined
    const rootInfoPath = 'packages/linked/root-info.mjs'
    // The `@` in the filesystem name is percent-encoded.
    const placeholderRootInfoUrl = `file:///%40linkedPackages/${rootInfoPath}`

    test.beforeAll(async () => {
      await next.start()
      if (!isNextDeploy) {
        const { stdout } = await promisify(execFile)(
          'node',
          ['prepare-deploy-additional-root.mjs'],
          { cwd: next.testDir }
        )
        externalRoot = stdout.trim()
      }

      await next.call('start')
    })

    test.afterAll(async () => {
      try {
        await next.stop()
      } finally {
        if (!isNextDeploy && externalRoot) {
          await remove(externalRoot)
        }
      }
    })

    test('resolves a linked package, sibling dependency, and next/dist', async ({ browser }) => {
      await openPage(browser, next, '/')

      await expect(await element(browser, '#value')).toHaveText('linked-initial-/next-plugin')
    })

    test('handles absolute paths and an additional root in dependencies from a webpack loader', async ({
      browser,
    }) => {
      await openPage(browser, next, '/loader')
      await expect(await element(browser, '#loader-value')).toHaveText('processed')
    })

    test('runs a webpack loader on a file in an additional root', async ({ browser }) => {
      await openPage(browser, next, '/loader')
      await expect(await element(browser, '#linked-loader-value')).toHaveText('processed')
    })

    test('passes the path of a file in an additional root to PostCSS', async ({ browser }) => {
      await openPage(browser, next, '/postcss')
      await element(browser, '#postcss-from')
      expect(
        await browser.evaluate(
          `getComputedStyle(document.querySelector('#postcss-from'), '::after').content`
        )
      ).toBe('"from-exists"')
    })

    test('uses a placeholder for import.meta.url in an additional root', async ({ browser }) => {
      const $ = cheerio.load(await (await fetch(next.url + '/root-info')).text())
      expect(JSON.parse($('#server-root-info').text())).toEqual({
        url: placeholderRootInfoUrl,
      })

      await openPage(browser, next, '/root-info')
      const info = await element(browser, '#client-root-info')
      await expect
        .poll(async () => JSON.parse((await info.textContent())!), { timeout: 3_000 })
        .toEqual({ url: placeholderRootInfoUrl })
    })

    test('reports initialization warnings when startup succeeds', async () => {
      const cliOutput = await next.get<string>('cliOutput')
      expect(cliOutput).toContain('Invalid Turbopack additional root')
      expect(cliOutput).not.toContain('overlaps the project root')
    })

    if (isNextDev) {
      test('tracks updates in an additional root', async ({ browser }) => {
        await openPage(browser, next, '/')

        await next.patchFile(
          path.relative(next.testDir, path.join(externalRoot!, 'packages/linked/index.js')),
          (content) => content!.replace('linked-', 'updated-'),
          async () => {
            await expect(await element(browser, '#value')).toHaveText(
              'updated-initial-/next-plugin',
              { timeout: 3_000 }
            )
          }
        )
      })
    }

    if (isNextStart) {
      test('emits additional-root files and cross-root symlinks in the NFT', async () => {
        const nftPath = path.join(next.testDir, '.next/server/app/page.js.nft.json')
        const nft = await readJson(nftPath)
        expect(path.resolve(path.dirname(nftPath), nft.additionalRoots[0].path)).toBe(externalRoot!)
        const crossRootSymlinks = nft.symlinks
          .filter((symlink: [number, string, number?]) => symlink.length === 3)
          .map(([fileIndex, target, additionalRootIndex]: [number, string, number]) => ({
            file: nft.files[fileIndex],
            target,
            additionalRoot: nft.additionalRoots[additionalRootIndex].name,
          }))
        const additionalRoots = nft.additionalRoots.map((root: any) => {
          const copy = { ...root }
          delete copy.fileHashes
          copy.path = '<temporary-root>'
          return copy
        })

        await expectInlineSnapshot(
          crossRootSymlinks,
          `
       [
         {
           "additionalRoot": "@linkedPackages",
           "file": "../../node_modules/sibling-639f6b1f4617eee0",
           "target": "node_modules/sibling",
         },
       ]
      `
        )
        await expectInlineSnapshot(
          additionalRoots,
          `
       [
         {
           "files": [
             "node_modules/sibling/index.js",
             "node_modules/sibling/package.json",
           ],
           "name": "@linkedPackages",
           "path": "<temporary-root>",
           "symlinks": [],
         },
       ]
      `
        )
      })

      test('provides relocatable synthetic symlinks through adapter assets', async () => {
        const buildComplete: Parameters<NonNullable<NextAdapter['onBuildComplete']>>[0] =
          await next.call('readJSON', 'build-complete.json')
        const rootOutput = buildComplete.outputs.appPages.find((output) => output.pathname === '/')
        expect(rootOutput).toBeDefined()
        expect(rootOutput).not.toHaveProperty('assetSymlinks')

        const crossRootAsset = Object.entries(rootOutput!.assets).find(([destination]) =>
          path.basename(destination).startsWith('sibling-')
        )
        expect(crossRootAsset).toBeDefined()

        const [destination, source] = crossRootAsset!
        const stagingRoot = path.join(buildComplete.distDir, 'adapter', 'synthetic_symlinks')
        expect(path.dirname(source)).toBe(stagingRoot)
        expect(path.basename(source)).toMatch(/^[0-9a-f]{32}$/)
        expect((await fs.lstat(source)).isSymbolicLink()).toBe(true)

        const target = path.join(
          'next_additional_roots',
          '@linkedPackages',
          'node_modules',
          'sibling'
        )
        const expectedPayload = path.relative(path.dirname(destination), target)
        expect(await fs.readlink(source)).toBe(expectedPayload)
        expect(path.normalize(path.join(path.dirname(destination), expectedPayload))).toBe(target)

        const expectedHash = crypto
          .createHash('sha256')
          .update('adapter-symlink-test')
          .update('link')
          .update(expectedPayload)
          .digest('hex')
        expect(rootOutput!.assetsHashes[destination]).toBe(expectedHash)

        const nft = await readJson(path.join(next.testDir, '.next/server/app/page.js.nft.json'))
        const [sourceFileIndex] = nft.symlinks.find(
          (symlink: [number, string, number?]) => symlink.length === 3
        )
        expect(rootOutput!.assetsHashes[destination]).not.toBe(nft.fileHashes[sourceFileIndex])

        const instrumentationNft = await readJson(
          path.join(next.testDir, '.next/server/instrumentation.js.nft.json')
        )
        expect(
          instrumentationNft.symlinks.some(
            (symlink: [number, string, number?]) => symlink.length === 3
          )
        ).toBe(true)
        expect(await fs.readdir(stagingRoot)).toEqual([path.basename(source)])

        const equivalentSources = buildComplete.outputs.appPages
          .map((output) => output.assets[destination])
          .filter(Boolean)
        expect(equivalentSources.length).toBeGreaterThan(1)
        expect(new Set(equivalentSources)).toEqual(new Set([source]))
      })

      test('runs after relocating standalone output away from the source root', async () => {
        await next.call('stop')
        const syntheticSymlinkRoot = path.join(next.testDir, '.next/adapter/synthetic_symlinks')
        await remove(syntheticSymlinkRoot)
        // The app's env lives in the host process. The fixture reads any value but '1' as unset.
        const { exitCode } = await next.call<{ exitCode: number }>('build', {
          env: { NEXT_TEST_CAPTURE_ADAPTER: '' },
        })
        expect(exitCode).toBe(0)
        expect(existsSync(syntheticSymlinkRoot)).toBe(false)

        const temporaryDirectory = await fs.mkdtemp(
          path.join(os.tmpdir(), 'next-additional-roots-')
        )
        const standaloneDirectory = path.join(temporaryDirectory, 'standalone')
        let server: ChildProcess | undefined

        try {
          const builtStandalone = path.join(next.testDir, '.next/standalone')
          await fs.cp(builtStandalone, standaloneDirectory, {
            recursive: true,
            verbatimSymlinks: true,
          })
          await remove(builtStandalone)
          await remove(externalRoot!)

          const stagedRoot = path.join(
            standaloneDirectory,
            'next_additional_roots',
            '@linkedPackages'
          )
          expect(existsSync(path.join(stagedRoot, 'node_modules/sibling/index.js'))).toBe(true)

          const nodeModulesDirectory = path.join(standaloneDirectory, '.next/node_modules')
          const linkName = (await fs.readdir(nodeModulesDirectory)).find((name) =>
            name.startsWith('sibling-')
          )
          expect(linkName).toBeDefined()
          const linkPath = path.join(nodeModulesDirectory, linkName!)
          const linkTarget = await fs.readlink(linkPath)
          expect(path.isAbsolute(linkTarget)).toBe(false)
          expect(path.resolve(nodeModulesDirectory, linkTarget)).toBe(
            path.join(stagedRoot, 'node_modules/sibling')
          )

          const appPort = await findPort()
          server = await initNextServerScript(
            path.join(standaloneDirectory, 'server.js'),
            /- Local:/,
            {
              ...process.env,
              ...(await next.get<Record<string, string>>('env')),
              NEXT_TEST_CAPTURE_ADAPTER: '',
              PORT: appPort.toString(),
            },
            undefined,
            { cwd: standaloneDirectory }
          )
          const response = await fetchViaHTTP(appPort, '/')
          expect(response.status).toBe(200)
          expect(await response.text()).toContain('linked-initial-/next-plugin')
        } finally {
          if (server) await killApp(server)
          await remove(temporaryDirectory)
        }
      })
    }
  }
)

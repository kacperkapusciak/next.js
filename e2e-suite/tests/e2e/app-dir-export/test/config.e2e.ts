// Ported from test/e2e/app-dir-export/test/config.test.ts
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { expectedFiles, expectedWhenTrailingSlashTrue, getFiles } from './app-dir-export.util.ts'

const source = 'test/e2e/app-dir-export/test/config.test.ts'
const isNextStart = process.env.NEXT_TEST_MODE === 'start'

const nextConfig = readFileSync(
  path.join(import.meta.dirname, '../../../../../test/e2e/app-dir-export/next.config.js'),
  'utf8'
)

test.describe('app dir - with output export', () => {
  if (isNextStart) {
    test.describe('with exportPathMap configured', () => {
      const next = createNextApp({
        source,
        setup: {
          files: {
            app: fileRef('../app'),
            'next.config.js': nextConfig.replace(
              'trailingSlash: true,',
              `trailingSlash: true,
       exportPathMap: async function (map) {
        return map
      },`
            ),
          },
          skipStart: true,
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should throw', async () => {
        const { exitCode, cliOutput } = await next.call<{ exitCode: number; cliOutput: string }>(
          'build'
        )
        expect(exitCode).toBe(1)
        expect(cliOutput).toContain(
          'The "exportPathMap" configuration cannot be used with the "app" directory. Please use generateStaticParams() instead.'
        )
      })
    })

    test.describe('without next config', () => {
      const next = createNextApp({
        source,
        setup: { files: { app: fileRef('../app') }, skipStart: true },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should error when running next export', async () => {
        const { exitCode } = await next.call<{ exitCode: number }>('build')
        expect(exitCode).toBe(0)
        expect(await getFiles(path.join(next.testDir, 'out'))).toEqual([])

        const result = await next.call<{ exitCode: number; stdout: string; stderr: string }>(
          'runCommand',
          ['export']
        )
        expect(result.exitCode).not.toBe(0)
        expect(result.stderr).toContain(
          `\`next export\` has been removed in favor of 'output: export' in next.config.js`
        )
        expect(result.stdout).not.toContain('Export successful. Files written to')
        expect(await getFiles(path.join(next.testDir, 'out'))).toEqual([])
      })
    })

    test.describe('with distDir configured', () => {
      const next = createNextApp({
        source,
        setup: {
          files: {
            app: fileRef('../app'),
            'next.config.js': nextConfig.replace(
              'trailingSlash: true,',
              `trailingSlash: true,
       distDir: 'output',`
            ),
          },
          skipStart: true,
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should correctly emit exported assets to config.distDir', async () => {
        const { exitCode } = await next.call<{ exitCode: number }>('build')
        expect(exitCode).toBe(0)
        const actualFiles = await getFiles(path.join(next.testDir, 'output'))
        const expected = await expectedFiles(next, expectedWhenTrailingSlashTrue)
        expect(actualFiles).toEqual(expect.arrayContaining(expected))
        expect(actualFiles).toHaveLength(expected.length)
      })
    })
  } else {
    test('skipped in dev', () => {})
  }
})

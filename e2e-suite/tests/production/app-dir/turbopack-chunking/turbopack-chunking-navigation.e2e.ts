// Ported from test/production/app-dir/turbopack-chunking/turbopack-chunking-navigation.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// These options and `build()` are from the source's `turbopack-chunking.util.ts`.

// Force the chunker to merge as much as possible into as few chunks as
// possible. `maxChunkSize` is disabled, since it must be at least 3 times
// `minChunkSize`.
const mergeAll = {
  minChunkSize: 100_000_000,
  maxMergeChunkSize: 100_000_000,
  maxChunkCountPerGroup: 1,
  maxChunkSize: 0,
}

// Server-side equivalent of `mergeAll`, with the maximum disabled so the
// large minimum doesn't raise it or produce a normalization warning.
const serverMergeAll = {
  minServerChunkSize: 100_000_000,
  maxMergeServerChunkSize: 100_000_000,
  maxServerChunkSize: 0,
}

// Merge as much as possible, but never into client chunks bigger than a small maximum size, and
// split chunks bigger than that.
const mergeAllWithMaxChunkSize = {
  ...mergeAll,
  minChunkSize: 5_000,
  maxMergeChunkSize: 20_000,
  maxChunkSize: 20_000,
}

// Merge everything on the client, but split server chunks bigger than a small maximum size.
// The default Node.js server merge threshold is 40 KB, so use a matching maximum.
const mergeAllWithMaxServerChunkSize = {
  ...mergeAll,
  maxServerChunkSize: 40_000,
}

// `experimental.turbopackChunking` only affects Turbopack production builds, so
// this suite is Turbopack-only. Webpack uses a different chunker and ignores it.
test.describe('experimental.turbopackChunking', { skip: !isTurbopack && 'Turbopack only' }, () => {
  const next = createNextApp({
    source: 'test/production/app-dir/turbopack-chunking/turbopack-chunking-navigation.test.ts',
    setup: {
      files: {
        app: fileRef('app'),
        components: fileRef('components'),
        'next.config.js': fileRef('next.config.js'),
      },
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function build(turbopackChunking: object) {
    const experimental = { turbopackChunking }
    await next.patchFile(
      'next.config.js',
      `module.exports = ${JSON.stringify({ experimental }, null, 2)}`
    )
    const { exitCode } = await next.call<{ exitCode: number }>('build')
    expect(exitCode).toBe(0)
  }

  // Component chunks of merged chunks must still work when merging respects a maximum size.
  const mergeAllWithMaxChunkSizeAndComponentChunks = {
    ...mergeAllWithMaxChunkSize,
    generateComponentChunks: true,
    minComponentChunkSize: 0,
  }

  for (const [name, chunking] of [
    ['custom chunking', { ...mergeAll, ...serverMergeAll }],
    ['maxChunkSize', mergeAllWithMaxChunkSize],
    ['maxChunkSize and component chunks', mergeAllWithMaxChunkSizeAndComponentChunks],
    ['maxServerChunkSize', mergeAllWithMaxServerChunkSize],
  ] as const) {
    test(`renders and navigates correctly with ${name}`, async ({ browser }) => {
      await build(chunking)
      await next.call('start')
      try {
        await openPage(browser, next, '/')
        await browser.locator('#home').waitFor({ timeout: 5_000 })
        await expect(browser.locator('#home')).toHaveText('home')
        await browser.locator('a[href="/a"]').click({ timeout: 5_000 })
        await browser.locator('#page-a').waitFor({ timeout: 10_000 })
        await expect(browser.locator('#page-a')).toHaveText('page a')
      } finally {
        await next.call('stop')
      }
    })
  }
})

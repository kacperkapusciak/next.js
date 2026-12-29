// Ported from test/e2e/app-dir/log-file/log-file.test.ts
// Sandbox: fresh
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { promisify } from 'node:util'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'

const nextBin = path.resolve(import.meta.dirname, '../../../../../packages/next/dist/bin/next')

async function browserWarnings(...args: string[]) {
  const { stdout } = await promisify(execFile)(process.execPath, [
    nextBin,
    'internal',
    'browser-warnings',
    ...args,
  ])
  return JSON.parse(stdout)
}

test.describe('log-file', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/log-file/log-file.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  function getLogFilePath(): string {
    const logFilePath = path.join(next.testDir, next.distDir, 'logs', 'next-development.log')
    return logFilePath
  }

  function hasLogFile(): boolean {
    const logPath = getLogFilePath()

    return fs.existsSync(logPath)
  }

  function readLogFile(): string {
    const logPath = getLogFilePath()
    if (fs.existsSync(logPath)) {
      return fs.readFileSync(logPath, 'utf8')
    }
    return ''
  }

  let previousLogContent = ''

  function normalizeLogContent(content: string): string {
    return (
      content
        // Strip lines containing "Download the React DevTools"
        .split('\n')
        .filter((line) => {
          if (!line.trim()) return false
          // Parse JSON and filter out the noise logs
          try {
            const log = JSON.parse(line)
            if (
              /Download the React DevTools|connected to ws at|received ws message|Next.js page already hydrated|Next.js hydrate callback fired|Compiling|Compiled|Ready in/.test(
                log.message
              )
            ) {
              return false
            }
            return true
          } catch {
            return false
          }
        })
        .map((line) => {
          const log = JSON.parse(line)
          expect(log.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
          log.timestamp = 'xxxx-xx-xxTxx:xx:xx.xxxZ'
          return JSON.stringify(log)
        })
        .join('\n')
    )
  }

  function getNewLogContent(): string {
    const currentContent = readLogFile()
    const newContent = currentContent.slice(previousLogContent.length)
    return normalizeLogContent(newContent)
  }

  test.beforeEach(async () => {
    await fetch(next.url + '/404')
    // Reset log tracking at the start of each test to only capture new logs
    previousLogContent = readLogFile()
  })

  test('should capture RSC logging in log file', async ({ browser }) => {
    // Request to RSC page and wait for hydration
    await openPage(browser, next, '/server')
    // Wait for logs to be written (increased timeout for batched logging)
    await setTimeout(2000)

    if (isNextDev) {
      await expect(async () => {
        const newLogContent = getNewLogContent()
        // The server logs will be replayed in the browser, but they'll not be forwarded to terminal,
        // as terminal already has them in the first place.
        await expectInlineSnapshot(
          newLogContent,
          `
         "{"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Server","level":"LOG","message":"RSC: This is a log message from server component"}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Server","level":"ERROR","message":"RSC: This is an error message from server component"}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Server","level":"WARN","message":"RSC: This is a warning message from server component"}"
        `
        )
      }).toPass({ timeout: 3_000 })
    } else {
      expect(hasLogFile()).toBe(false)
    }
  })

  test('should capture client logging in log file', async ({ browser }) => {
    // Make request to client page and wait for hydration
    await openPage(browser, next, '/client', { recordLogs: true })
    // Wait for console.log to be logged in browser
    await expect(async () => {
      const logs = await browserLogs(browser)
      expect(logs).toContain(
        expect.objectContaining({
          message: expect.stringContaining('Client: Complex circular object'),
          source: 'log',
        })
      )
      expect(logs).toContain(
        expect.objectContaining({
          message: 'Client: This is an error message from client component',
          source: 'error',
        })
      )
    }).toPass({ timeout: 3_000 })
    // Wait for logs to be written (reduced timeout with faster flush)
    await setTimeout(2000)

    if (isNextDev) {
      await expect(async () => {
        const newLogContent = getNewLogContent()
        // Only browser only logs are being forwarded to terminal
        await expectInlineSnapshot(
          newLogContent,
          `
         "{"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Browser","level":"LOG","message":"Client: Complex circular object: {\\"data\\":{\\"nested\\":{\\"items\\":[1,2,3],\\"value\\":42},\\"parent\\":\\"[Circular]\\"},\\"metadata\\":{\\"name\\":\\"safe stringify\\",\\"version\\":\\"1.0.0\\"},\\"name\\":\\"test\\"}"}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Browser","level":"ERROR","message":"Client: This is an error message from client component \\n    at ClientPage.useInsertionEffect (app/client/page.tsx:25:13)\\n  23 |     circularObj.data.parent = circularObj\\n  24 |     console.log('Client: Complex circular object:', circularObj)\\n> 25 |     console.error('Client: This is an error message from client component')\\n     |             ^\\n  26 |     console.warn('Client: This is a warning message from client component')\\n  27 |   }, [])\\n  28 | (app/client/page.tsx:25:13)"}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Server","level":"ERROR","message":"[browser] \\"Client: This is an error message from client component\\" \\"\\\\n    at ClientPage.useInsertionEffect (app/client/page.tsx:25:13)\\\\n  23 |     circularObj.data.parent = circularObj\\\\n  24 |     console.log('Client: Complex circular object:', circularObj)\\\\n> 25 |     console.error('Client: This is an error message from client component')\\\\n     |             ^\\\\n  26 |     console.warn('Client: This is a warning message from client component')\\\\n  27 |   }, [])\\\\n  28 |\\" \\"(app/client/page.tsx:25:13)\\""}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Browser","level":"WARN","message":"Client: This is a warning message from client component"}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Server","level":"WARN","message":"[browser] \\"Client: This is a warning message from client component\\" \\"(app/client/page.tsx:26:13)\\""}"
        `
        )
      }).toPass({ timeout: 3_000 })
    } else {
      expect(hasLogFile()).toBe(false)
    }
  })

  if (isNextDev) {
    test('reports browser warnings and failed assertions while logging continues', async ({
      browser,
    }) => {
      await openPage(browser, next, '/client')
      await browser.evaluate(() => {
        console.warn('warning during continuous output')
        console.assert(true, 'passing browser assertion')
        console.assert(false, 'failing browser assertion')
        window.setInterval(() => console.info('continuous output'), 20)
        return null
      })
      await expect(async () => {
        const log = getNewLogContent()
        expect(log).toContain('failing browser assertion')
        expect(log).toContain('continuous output')
      }).toPass({ timeout: 3_000 })
      const { warnings } = await browserWarnings(next.testDir)
      expect(warnings).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            level: 'WARN',
            message: 'warning during continuous output',
          }),
          expect.objectContaining({
            level: 'ASSERT',
            message: expect.stringContaining('failing browser assertion'),
          }),
        ])
      )
      expect(warnings).not.toContain(
        expect.objectContaining({
          message: expect.stringContaining('passing browser assertion'),
        })
      )
    })

    test('keeps complete records at the start of the bounded log tail', async () => {
      const file = path.join(path.dirname(getLogFilePath()), 'tail-test.log')
      const warn =
        JSON.stringify({
          source: 'Browser',
          level: 'WARN',
          message: 'first in tail',
        }) + '\n'
      // The warning and a single incomplete record fill the 256 KiB window.
      const tail = warn + '{"message":"'.padEnd(256 * 1024 - Buffer.byteLength(warn), 'x')
      fs.writeFileSync(file, '{}\n' + tail)
      try {
        expect(await browserWarnings('--log-file', file)).toEqual({
          truncated: true,
          browserEntries: 1,
          unreadableLines: 0,
          warnings: [{ level: 'WARN', message: 'first in tail', count: 1 }],
        })
        // Move the start one byte into the warning, so neither record is complete.
        fs.appendFileSync(file, 'x')
        expect(await browserWarnings('--log-file', file)).toEqual({
          truncated: true,
          browserEntries: 0,
          unreadableLines: 0,
          warnings: [],
        })
      } finally {
        fs.unlinkSync(file)
      }
      const error = await browserWarnings('--log-file', file).then(
        () => undefined,
        (reason) => reason
      )
      expect(error).toMatchObject({
        code: 1,
        stderr: expect.stringContaining(`No development log found at ${file}`),
      })
    })
  }

  // The snapshot includes an `ArrayBuffer.prototype.detached` warning that
  // only React 19+ emits during Pages Router SSR.
  test(
    'should capture logging in pages router',
    { skip: forceGate('!react18') },
    async ({ browser }) => {
      // Make request to page with getServerSideProps
      await openPage(browser, next, '/pages-router-page')
      // Wait for logs to be written (increased timeout for batched logging)
      await setTimeout(2000)

      if (isNextDev) {
        await expect(async () => {
          const newLogContent = getNewLogContent()
          await expectInlineSnapshot(
            newLogContent,
            `
         "{"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Server","level":"LOG","message":"Pages Router SSR: This is a log message from getServerSideProps"}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Server","level":"ERROR","message":"Pages Router SSR: This is an error message from getServerSideProps"}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Server","level":"WARN","message":"Pages Router SSR: This is a warning message from getServerSideProps"}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Server","level":"LOG","message":"Pages Router isomorphic: This is a log message from render"}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Server","level":"ERROR","message":"React encountered an empty buffer when writing in an environment that does not support ArrayBuffer.prototype.detached. This could be a security issue if the buffer was not actually empty. Please use a modern Edge runtime that supports ArrayBuffer.prototype.detached."}
         {"timestamp":"xxxx-xx-xxTxx:xx:xx.xxxZ","source":"Browser","level":"LOG","message":"Pages Router isomorphic: This is a log message from render"}"
        `
          )
        }).toPass({ timeout: 3_000 })
      } else {
        expect(hasLogFile()).toBe(false)
      }
    }
  )
})

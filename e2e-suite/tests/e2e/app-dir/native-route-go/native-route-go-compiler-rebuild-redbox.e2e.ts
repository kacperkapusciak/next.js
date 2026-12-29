// Ported from test/e2e/app-dir/native-route-go/native-route-go-compiler-rebuild-redbox.test.ts
// Inlines setupNativeGoRouteTest() from test/e2e/app-dir/native-route-go-utils.ts
import { stripVTControlCharacters } from 'node:util'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// Vercel provisions Go only when the adapter is enabled.
test.describe(
  'native-route-go',
  { skip: forceGate('dev && turbopack && (!vercel || adapter)') },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/native-route-go/native-route-go-compiler-rebuild-redbox.test.ts',
      setup: {
        env: {
          // Node's route-table watcher also needs polling in this fixture.
          WATCHPACK_POLLING: '50',
          TURBO_ENGINE_IGNORE_DIRTY: '1',
          TURBO_ENGINE_SNAPSHOT_IDLE_TIMEOUT_MILLIS: '1000',
          TURBO_ENGINE_SNAPSHOT_MIN_ACTIVE_TIME_MILLIS: '0',
        },
      },
    })
    const nativePids = new Set<number>()
    const data = async (url = '/native/example') => {
      const response = await fetch(next.url + url)
      expect(response.status).toBe(201)
      const result = await response.json()
      nativePids.add(result.pid)
      return result
    }
    test.beforeAll(() => next.start())
    test.afterAll(async () => {
      await next.stop()
      for (const pid of nativePids) {
        await expect.poll(() => isRunning(pid), { timeout: 3_000 }).toBe(false)
      }
    })

    const route = 'app/(group)/native/[id]/route.go'

    test('shows a Go syntax error at the source location and clears it after a fix', async ({
      browser,
    }) => {
      await data()
      await openPage(browser, next, '/')
      const source = await next.call<string>('readFile', route)
      const invalidLine = 'var brokenGoRoute = )'
      const lines = source.trimEnd().split('\n')
      const line = lines.length + 2
      const column = invalidLine.indexOf(')') + 1
      const outputStart = (await next.get<string>('cliOutput')).length

      await next.patchFile(route, `${lines.join('\n')}\n\n${invalidLine}\n`, async () => {
        // The Go worker may still be restarting/rebuilding right after patchFile,
        // which can transiently reject the fetch with ECONNRESET before returning 500.
        await expect
          .poll(async () => (await fetch(next.url + '/native/error')).status, { timeout: 15_000 })
          .toBe(500)
        await overlay(browser).waitForRedbox({ waitInMs: 15_000 })
        const frame = await overlay(browser).getRedboxSource()
        expect(frame).toContain(`${route} (${line}:${column})`)
        expect(frame).toContain('Go compiler error: syntax error')
        expect(frame).toContain(`> ${line} | ${invalidLine}`)
        expect(
          stripVTControlCharacters((await next.get<string>('cliOutput')).slice(outputStart))
        ).toContain(`${route}:${line}:${column}`)
      })

      await expect(async () => {
        expect((await data()).id).toBe('example')
      }).toPass({ timeout: 15_000 })
      await overlay(browser).waitForNoRedbox()
    })
  }
)

// Ported from test/development/mcp-server/mcp-server-get-logs.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('get-logs MCP tool', () => {
  const next = createNextApp({
    source: 'test/development/mcp-server/mcp-server-get-logs.test.ts',
    setup: { files: fileRef('fixtures/log-file-app') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function callGetLogs(id: string): Promise<string> {
    const response = await fetch(`${next.url}/_next/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id,
        method: 'tools/call',
        params: { name: 'get_logs', arguments: {} },
      }),
    })

    const text = await response.text()
    const match = text.match(/data: ({.*})/s)
    const result = JSON.parse(match![1])
    return result.result?.content?.[0]?.text
  }

  test('should return log file path via MCP get_logs tool', async ({ browser }) => {
    // Generate some logs by visiting pages that create log entries
    await openPage(browser, next, '/server')
    await openPage(browser, next, '/client')
    await openPage(browser, next, '/pages-router-page')

    await expect(async () => {
      const sessionId = 'test-mcp-logs-' + Date.now()
      const responseText = await callGetLogs(sessionId)
      const response = JSON.parse(responseText)

      expect(response).toMatchObject({
        logFilePath: expect.stringContaining('logs/next-development.log'),
      })
    }).toPass({ timeout: 3000 })
  })
})

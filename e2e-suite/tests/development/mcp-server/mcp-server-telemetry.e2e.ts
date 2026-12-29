// Ported from test/development/mcp-server/mcp-server-telemetry.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'
import { callMcpTool } from './mcp-server.util.ts'

const { findAllTelemetryEvents } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('mcp-server telemetry tracking', () => {
  const next = createNextApp({
    source: 'test/development/mcp-server/mcp-server-telemetry.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      env: {
        CI: '1',
        NEXT_TELEMETRY_DISABLED: '',
        NEXT_TELEMETRY_DEBUG: '1',
        // The parent `next dev` process escalates SIGTERM to SIGKILL after 100ms
        // by default (`NEXT_EXIT_TIMEOUT_MS`), which can kill the child before
        // shutdown cleanup flushes MCP telemetry events.
        NEXT_EXIT_TIMEOUT_MS: '30000',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const callTool = (name: string) => callMcpTool(next.url, `telemetry-test-${Date.now()}`, name)

  test('should record MCP tool usage telemetry on server shutdown', async ({ browser }) => {
    // Call different MCP tools
    await callTool('get_project_metadata')
    await callTool('get_logs')
    await callTool('get_errors')

    // Open browser and call page_metadata
    await openPage(browser, next, '/')
    await callTool('get_page_metadata')

    // Call some tools multiple times
    await callTool('get_project_metadata')
    await callTool('get_errors')

    // Stop the dev server to trigger telemetry recording
    // Use SIGTERM so cleanup handlers can run
    await next.call('stop', 'SIGTERM')

    // Parse telemetry from CLI output
    const output = await next.get<string>('cliOutput')
    const events = findAllTelemetryEvents(output, 'NEXT_MCP_TOOL_USAGE')

    // Verify telemetry events were recorded
    expect(events.length).toBeGreaterThan(0)

    // Check that specific tools were tracked
    const toolUsages = new Map(events.map((e) => [e.toolName, e.invocationCount]))

    // get_project_metadata was called 2 times
    expect(toolUsages.get('mcp/get_project_metadata')).toBe(2)

    // get_errors was called 2 times
    expect(toolUsages.get('mcp/get_errors')).toBe(2)

    // get_logs was called 1 time
    expect(toolUsages.get('mcp/get_logs')).toBe(1)

    // get_page_metadata was called 1 time
    expect(toolUsages.get('mcp/get_page_metadata')).toBe(1)
  })
})

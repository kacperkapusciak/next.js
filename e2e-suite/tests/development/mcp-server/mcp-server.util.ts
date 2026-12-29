import { loadRepoHelper } from '../../../support/overlay.ts'

export const { launchStandaloneSession } = await loadRepoHelper<
  typeof import('../../../../test/development/mcp-server/test-utils.ts')
>('test/development/mcp-server/test-utils.ts')

/** Calls an MCP tool of the dev server and returns the JSON-RPC response. */
export async function callMcpTool(url: string, id: string, name: string, args: object = {}) {
  const response = await fetch(`${url}/_next/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  })

  const text = await response.text()
  const match = text.match(/data: ({.*})/s)
  if (!match) throw new Error(`Failed to parse response for tool ${name}`)
  return JSON.parse(match[1])
}

/** The JSON that a tool returns as text. */
export async function readMcpTool(url: string, id: string, name: string) {
  const { result } = await callMcpTool(url, id, name)
  return JSON.parse(result?.content?.[0]?.text)
}

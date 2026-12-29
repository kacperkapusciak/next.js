import type { NextApp } from '../../../support/next-app.ts'

/** `getOutputLogJson()` from `test/e2e/on-request-error/_testing/utils`. */
export async function getOutputLogJson(
  next: NextApp,
  outputLogPath: string
): Promise<Record<string, unknown>> {
  if (!(await next.call<boolean>('hasFile', outputLogPath))) return {}
  return JSON.parse(await next.call<string>('readFile', outputLogPath))
}

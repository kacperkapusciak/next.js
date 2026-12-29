export function filterNavigationStartLogs(logs: Array<{ message: string }>) {
  const result: string[] = []
  for (const log of logs) {
    if (log.message.startsWith('[Router Transition Start]')) {
      result.push(log.message)
    }
  }
  return result
}

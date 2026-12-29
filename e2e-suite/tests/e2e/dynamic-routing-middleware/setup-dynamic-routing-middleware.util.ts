import { test } from '@e2e-dev/web'
import { createNextApp, fileRef } from '../../../support/next-app.ts'

export function setupDynamicRoutingMiddleware(source: string) {
  const next = createNextApp({
    source,
    setup: {
      files: fileRef('../dynamic-routing'),
      skipStart: true,
      disableAutoSkewProtection: true,
    },
  })

  test.beforeAll(async () => {
    await next.start()
    await next.patchFile(
      'middleware.js',
      `
import { NextResponse } from 'next/server'
export default function middleware() {
  return NextResponse.next()
}
`
    )
    await next.call('start')
  })
  test.afterAll(() => next.stop())

  return { next, middlewareEnabled: true }
}

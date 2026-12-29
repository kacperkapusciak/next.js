import { surfaceOf } from '@e2e-dev/web'
import { engine } from './engine.ts'

/**
 * The Playwright page behind `browser`, for what e2e has no API for: console
 * and request events, idle waits, and the repo's own `createRouterAct`. Actions
 * and assertions belong on `browser`, where e2e records them.
 */
export function livePage() {
  return surfaceOf(engine)!.page()
}

/** `waitForIdleNetwork()`: waits on the page that is already open. */
export function waitForIdleNetwork() {
  return livePage().waitForLoadState('networkidle')
}

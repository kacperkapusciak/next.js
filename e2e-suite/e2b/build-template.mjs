// Builds the sandbox image: this repo at one commit, installed and built, with
// the browsers of both runners. Usage: E2B_API_KEY=... node build-template.mjs <commit>
import { Template, defaultBuildLogger } from 'e2b'

const commit = process.argv[2]
if (!/^[0-9a-f]{40}$/.test(commit ?? '')) {
  throw new Error('usage: node build-template.mjs <full commit sha>')
}

const template = Template()
  .fromImage('node:24-bookworm')
  .setUser('root')
  .runCmd('apt-get update && apt-get install -y git rsync procps && corepack enable')
  .runCmd('mkdir -p /repo && chown user:user /repo')
  .setUser('user')
  .setWorkdir('/repo')
  .setEnvs({ COREPACK_ENABLE_DOWNLOAD_PROMPT: '0', NEXT_TELEMETRY_DISABLED: '1' })
  .runCmd(
    `git init -q && git remote add origin https://github.com/kacperkapusciak/next.js.git && git fetch -q --depth 1 origin ${commit} && git checkout -q FETCH_HEAD`
  )
  .runCmd('pnpm install --frozen-lockfile')
  .runCmd('pnpm build')
  .setUser('root')
  .runCmd('pnpm exec playwright install-deps chromium')
  .setUser('user')
  .runCmd('pnpm exec playwright install chromium')
  .runCmd(
    'mkdir -p e2e-suite && cd e2e-suite && npm init -y >/dev/null && npm install --save-exact e2e@0.26.1 @e2e-dev/web@0.17.2 && npx e2e-web install chromium'
  )
  // `native-route-go` compiles Go, and `create-next-app-default` installs the packed build.
  .setUser('root')
  .runCmd(
    'curl -fsSL https://go.dev/dl/go1.24.0.linux-amd64.tar.gz | tar -xz -C /usr/local && ln -s /usr/local/go/bin/go /usr/local/bin/go'
  )
  .setUser('user')
  .runCmd('pnpm turbo run pack-for-isolated-tests')

const info = await Template.build(template, `nextjs-e2e-full-${commit.slice(0, 12)}`, {
  cpuCount: 4,
  memoryMB: 8192,
  onBuildLogs: defaultBuildLogger(),
})
console.log(JSON.stringify(info))

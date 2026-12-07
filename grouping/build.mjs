import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const root = import.meta.dirname
const commit = '9c2670d3bce5275e0d1610272958121af87787bb' // dsh-v0.2.2-rc.5
const expected = 'd7e92bbf615e49ecae2e76fdcee83930192d63dd10574e136f478c1aedbc0227'
const pkg = 'packages/client/ui-model-selection'
const entry = `${pkg}/src/client/`
const css = `${entry}ModelSelect.module.css`
const tsx = `${entry}ModelSelect.tsx`
const preset = 'packages/client/tsdown.client.ts'
const src = ['catalog.ts', 'directory.ts', 'index.ts', 'locales.ts', 'provider-order.ts', 'service.ts', 'slots.ts']
const pins = {
  [preset]: '5f5aabf3436bb9e6d0097ad942f7ae373470947a4f3eb0bac4680f2f9bcc81e9',
  'packages/client/modules/src/assets.ts': 'c8a7f05107fc1251cdcaeaa74dacfe5b0ec4ea2cdb52d66cfdcc846a80c20d5e',
  'packages/client/modules/src/client/manifest.ts': 'd18d83549dbe786ffd319e4bc18ffb0a03deb507a67bd3b00c06d7d087532b8b',
  'packages/client/web/src/platform.ts': '5d76ea268c94a98d5938623a1928211862861700db177ec088dc66110871a079',
  'scripts/bundle-input-isolation.ts': '0db3fdd8971a26ec35ede549d75e666d2ae0a38d7f0aa830bf93a2a90c7093f5',
  'scripts/client-build-environment.ts': '87b9aa669d55f384f04788474ed1189865ae00b4d3e253b2f68a46cbebffd094',
  'scripts/experimental-package-policy.ts': '4b32c43bb11aca99691dc113a922fa963b6b0823cd8462d19c1c1aa524e005c1',
  [`${pkg}/package.json`]: 'bdc1aa0f76152fed6e38226a313349fa725a384a37e3a7864310e17e539696d0',
  [`${pkg}/tsdown.config.ts`]: 'c91c9bf731f1ab5e640dd8c40df1b6eeada805eef7f713bc1d09f832f6be395a',
  [`${pkg}/src/index.ts`]: '4a27dae71056521f33897160de6cf497bb5949bda12f37ea485fb7a5e54d48ff',
  [`${entry}catalog.ts`]: '751568938f6918a8e7734b44ab003bdf53e9390d7264dab6501fb582558a955d',
  [`${entry}directory.ts`]: '0057e35eaad9ae974a32efbc12beb91f620490eb61169e069f4ad5e2a919cfb6',
  [`${entry}index.ts`]: '989435b6b350cbbdd9e1b57cbaf9cc9c70a4969d40e24345ad2a8c5f1f9f7e46',
  [`${entry}locales.ts`]: '18d7a56687ff7c6b36d0fb5669af669ef3bb86b5b0c39ab266cacb8f088c5f4a',
  [`${entry}provider-order.ts`]: '4eec9d5c9a7c5224102a6438260ce96d5c52b228bf070faf73258d645cb80638',
  [`${entry}service.ts`]: '9330fa5c11ec4fbfb4188168fd58119f3e7bc270bf1b1b685d273c1b7b2f8864',
  [`${entry}slots.ts`]: '9c8832e9f4566f00cd51a1647e48f6ab77eebff9be3af7c7bc16f87050b769df',
  [tsx]: 'd20c4a1a80a6548063a9f771588e4fe9e1937af18ddd50709d3bc58eeae5f9ab',
  [css]: '30c8644eb09dedfe1ac79675c2b1873284db11a9921f02b73ddb17ab4591cf3d',
}

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const verify = (filename, bytes, digest) => {
  const actual = sha(bytes)
  if (actual !== digest) throw new Error(`${filename}: expected ${digest}, got ${actual}`)
}
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !/^(?:dsh_client_|npm_config_|git_)/i.test(key) && !/^(?:node_options|node_path)$/i.test(key)))
env.NODE_ENV = 'production'
// Never read the real npm or Git config to build this scratch tree.
env.GIT_CONFIG_NOSYSTEM = '1'

function run(command, args, cwd, capture = false) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} exited with ${result.status ?? result.signal}`)
  return result.stdout?.trim()
}
const npm = (args, cwd, capture = false) => process.platform === 'win32'
  ? run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `npm ${args.join(' ')}`], cwd, capture)
  : run('npm', args, cwd, capture)

async function download(path, digest) {
  const url = `https://raw.githubusercontent.com/deepseek-ai/deepseek-harness/${commit}/${path}`
  for (let attempt = 0; ; attempt++) {
    let bytes
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      bytes = Buffer.from(await res.arrayBuffer())
    } catch (err) {
      if (attempt === 3) throw new Error(`Failed to fetch ${url}`, { cause: err })
      await delay(1_000 * (attempt + 1))
      continue
    }
    verify(path, bytes, digest)
    return bytes
  }
}

async function main() {
  if (process.version !== 'v26.13.1') throw new Error('Use Node.js v26.13.1 (the verified version).')
  const buildRoot = join(root, '.build')
  if (!existsSync(buildRoot)) mkdirSync(buildRoot)
  const scratch = mkdtempSync(join(buildRoot, 'run-'))
  console.log(`Clean build workspace: ${scratch}`)
  const save = (path, bytes) => {
    const dest = join(scratch, path)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, bytes)
  }
  save('.empty-git-config', '')
  save('.empty-npm-user', '')
  save('.empty-npm-global', '')
  env.GIT_CONFIG_GLOBAL = join(scratch, '.empty-git-config')
  const npmConfig = ['--userconfig=.empty-npm-user', '--globalconfig=.empty-npm-global', '--cache=.npm-cache', '--registry=https://registry.npmjs.org']
  const npmVersion = npm(['--version', ...npmConfig], scratch, true)
  if (npmVersion !== '11.20.0') throw new Error(`Use npm 11.20.0 (got ${npmVersion}).`)
  for (const file of ['package.json', 'package-lock.json']) copyFileSync(join(root, file), join(scratch, file))
  const entries = Object.entries(pins)
  for (let offset = 0; offset < entries.length; offset += 4) {
    await Promise.all(entries.slice(offset, offset + 4).map(async ([path, digest]) => save(path, await download(path, digest))))
  }
  npm(['ci', ...npmConfig, '--ignore-scripts', '--no-audit', '--no-fund'], scratch)
  save('grouped-models.patch', readFileSync(join(root, 'grouped-models.patch'), 'utf8').replaceAll('\r\n', '\n'))
  // A nested repo keeps patch paths scoped to scratch even if this package lives in a git checkout.
  run('git', ['init', '--quiet', '--template='], scratch)
  run('git', ['-c', 'core.autocrlf=false', 'apply', '--check', 'grouped-models.patch'], scratch)
  run('git', ['-c', 'core.autocrlf=false', 'apply', 'grouped-models.patch'], scratch)
  verify(tsx, readFileSync(join(scratch, tsx)), 'ba8dd78be4979ffc156c89c98c9d71c72353b474529e8cd51d255e385748dc52')
  verify(css, readFileSync(join(scratch, css)), '677d3c6eb2d83422022b761a1c523ae291a8961b06e2fc0d5f34fcb4bb9f5106')

  // The upstream [hash] depends on the absolute CSS filename. Pin its known
  // value for this one module to make JS bytes independent of checkout path.
  const config = readFileSync(join(scratch, preset), 'utf8')
  const from = "cssModules: { pattern: '[hash]_[local]' }"
  if (config.split(from).length !== 2) throw new Error('Unexpected CSS Modules build preset')
  save(preset, config.replace(from, "cssModules: { pattern: 'G8ia1G_[local]' }"))

  const cwd = join(scratch, pkg)
  const tool = rel => join(scratch, 'node_modules', rel)
  run(process.execPath, [tool('typescript/bin/tsc'), '--target', 'es2024', '--module', 'esnext', '--moduleResolution', 'bundler',
    '--jsx', 'react-jsx', '--rewriteRelativeImportExtensions', '--sourceMap', '--rootDir', 'src', '--outDir', 'lib/types',
    '--strict', '--noCheck', 'src/index.ts', 'src/client/ModelSelect.tsx', ...src.map(file => `src/client/${file}`)], cwd)
  run(process.execPath, [tool('tsdown/dist/run.mjs'), '--env.DSH_BUILD_FACE', 'client'], cwd)
  const client = join(cwd, 'lib/client.js')
  verify('lib/client.js', readFileSync(client), expected)
  run(process.execPath, ['--check', client], cwd)
  console.log(`Verified SHA-256 ${expected}\n${client}`)
  console.log(`Source map (not byte-pinned): ${client}.map`)
}

main().catch(error => { console.error(error); process.exitCode = 1 })

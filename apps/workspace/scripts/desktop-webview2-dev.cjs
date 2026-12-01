const path = require('node:path')
const os = require('node:os')
const net = require('node:net')
const { spawn } = require('node:child_process')

const workspaceDir = path.resolve(__dirname, '..')
const repoRoot = path.resolve(workspaceDir, '..', '..')
const projectPath = path.join(workspaceDir, 'webview2-poc', 'Momentum.WebView2.Poc.csproj')
const viteEntry = path.join(workspaceDir, 'node_modules', 'vite', 'bin', 'vite.js')
const dotnetHome = path.join(os.tmpdir(), 'momentum-dotnet-cli')

async function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        server.close()
        reject(new Error('Не удалось выбрать локальный порт для тестового интерфейса'))
        return
      }
      const { port } = address
      server.close((error) => error ? reject(error) : resolve(port))
    })
  })
}

async function waitForPort(port, serverProcess) {
  const deadline = Date.now() + 20000
  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) {
      throw new Error('Локальный интерфейс MOMENTUM не запустился')
    }
    try {
      await new Promise((resolve, reject) => {
        const socket = net.connect(port, '127.0.0.1')
        socket.once('connect', () => { socket.destroy(); resolve() })
        socket.once('error', reject)
      })
      return
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
  throw new Error('Истекло время ожидания локального интерфейса MOMENTUM')
}

async function main() {
  const port = await findFreePort()
  const vite = spawn(process.execPath, [viteEntry, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: workspaceDir,
    env: process.env,
    stdio: 'inherit',
  })

  try {
    await waitForPort(port, vite)
    const app = spawn('dotnet', ['run', '--project', projectPath, '--no-launch-profile'], {
      cwd: repoRoot,
      env: {
        ...process.env,
        DOTNET_CLI_HOME: dotnetHome,
        DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
        MOMENTUM_WORKSPACE_URL: `http://127.0.0.1:${port}/`,
      },
      stdio: 'inherit',
    })
    const exitCode = await new Promise((resolve, reject) => {
      app.once('error', reject)
      app.once('exit', (code) => resolve(code ?? 1))
    })
    process.exitCode = exitCode
  } finally {
    vite.kill()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})

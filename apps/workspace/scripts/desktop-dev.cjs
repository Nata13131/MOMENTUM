const path = require('node:path')
const { spawn } = require('node:child_process')

async function startDesktop() {
  const appDirectory = path.resolve(__dirname, '..')
  const vite = await import('vite')
  const viteServer = await vite.createServer({
    configFile: path.join(appDirectory, 'vite.config.ts'),
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
  })

  await viteServer.listen()
  const electronCli = require.resolve('electron/cli.js')
  const electron = spawn(process.execPath, [electronCli, appDirectory], {
    cwd: appDirectory,
    env: { ...process.env, VITE_DEV_SERVER_URL: 'http://127.0.0.1:5173' },
    stdio: 'inherit',
  })

  const stop = () => electron.kill()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)

  const exitCode = await new Promise((resolve) => {
    electron.once('exit', resolve)
  })
  await viteServer.close()
  process.exit(exitCode ?? 0)
}

startDesktop().catch((error) => {
  console.error(error)
  process.exit(1)
})

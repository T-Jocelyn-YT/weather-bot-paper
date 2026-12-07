const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { resolveInside, startDashboardServer } = require('./serveDashboard.cjs')

test('request paths cannot escape the dashboard directory', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-root-'))
  fs.writeFileSync(path.join(root, 'index.html'), '<p>ok</p>')
  assert.equal(path.basename(resolveInside(root, '/')), 'index.html')
  for (const sample of ['/', '/index.html', '/../package.json', '/%2e%2e/package.json', '/..\\..\\secret']) {
    const resolved = resolveInside(root, sample)
    if (resolved != null) {
      assert.ok(
        resolved === root || resolved.startsWith(root + path.sep),
        `${sample} resolved outside the dashboard: ${resolved}`
      )
    }
  }
  fs.rmSync(root, { recursive: true, force: true })
})

test('jpeg textures are served as images', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-jpeg-'))
  fs.writeFileSync(path.join(root, 'index.html'), '<title>ok</title>')
  fs.writeFileSync(path.join(root, 'earth-night.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]))
  const { server, url } = await startDashboardServer(root)
  try {
    const image = await fetch(new URL('earth-night.jpg', url))
    assert.equal(image.status, 200)
    assert.equal(image.headers.get('content-type'), 'image/jpeg')
  } finally {
    await new Promise((resolve) => server.close(resolve))
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('server serves the preview index and rejects writes', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-serve-'))
  fs.writeFileSync(path.join(root, 'index.html'), '<title>Weather Bot Paper</title>')
  const { server, url } = await startDashboardServer(root)
  try {
    const page = await fetch(url)
    assert.equal(page.status, 200)
    assert.match(await page.text(), /Weather Bot Paper/)
    const denied = await new Promise((resolve, reject) => {
      const req = http.request(url, { method: 'POST' }, (res) => {
        res.resume()
        resolve(res.statusCode)
      })
      req.on('error', reject)
      req.end()
    })
    assert.equal(denied, 405)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    fs.rmSync(root, { recursive: true, force: true })
  }
})

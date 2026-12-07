const http = require('http')
const fs = require('fs')
const path = require('path')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
}

function contentType(file) {
  return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'
}

/** Map a request path onto a file inside root, or null if it escapes root. */
function resolveInside(root, urlPath) {
  const rootResolved = path.resolve(root)
  let pathname = '/'
  try {
    pathname = decodeURIComponent(new URL(urlPath, 'http://127.0.0.1').pathname)
  } catch {
    return null
  }
  if (pathname.includes('\\') || pathname.includes('\0')) return null
  if (pathname === '/') pathname = '/index.html'
  const file = path.resolve(rootResolved, `.${pathname}`)
  if (file !== rootResolved && !file.startsWith(rootResolved + path.sep)) return null
  return file
}

function startDashboardServer(root) {
  const rootResolved = path.resolve(root)
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' })
      res.end()
      return
    }
    const file = resolveInside(rootResolved, req.url || '/')
    if (!file) {
      res.writeHead(403)
      res.end()
      return
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404)
        res.end('Not found')
        return
      }
      res.writeHead(200, {
        'Content-Type': contentType(file),
        'Content-Length': data.length,
        'Cache-Control': 'no-store',
      })
      if (req.method === 'HEAD') res.end()
      else res.end(data)
    })
  })

  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      resolve({ server, url: `http://127.0.0.1:${address.port}/` })
    })
  })
}

module.exports = { startDashboardServer, resolveInside }

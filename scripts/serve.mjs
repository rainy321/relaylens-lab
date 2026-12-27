import { createServer } from 'node:http'
import { readFile, realpath } from 'node:fs/promises'
import { relative, extname, isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = await realpath(fileURLToPath(new URL('../docs/', import.meta.url)))
const port = Number(process.env.PORT || 17375)
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.hocon': 'application/json',
  '.md': 'text/plain',
  '.txt': 'text/plain',
}
createServer(async (req, res) => {
  const end = (status, data = '') => {
    res.writeHead(status)
    res.end(req.method === 'HEAD' ? undefined : data)
  }
  if (!['GET', 'HEAD'].includes(req.method)) return end(405)
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
    const filename = await realpath(resolve(root, path === '/' ? 'index.html' : path.slice(1)))
    const rel = relative(root, filename)
    if (rel.startsWith('..') || isAbsolute(rel) || !mime[extname(filename)]) return end(404)
    const data = await readFile(filename)
    res.setHeader('Content-Type', mime[extname(filename)])
    res.setHeader('Content-Length', data.length)
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    end(200, data)
  } catch {
    end(404)
  }
}).listen(port, '127.0.0.1', () => console.log('RelayLens at http://127.0.0.1:' + port + '/'))

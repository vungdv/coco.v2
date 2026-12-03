// A static server for the assembled site, mounted at /coco.v2/ like GitHub Pages. No dependencies.
// Usage: node scripts/serve.mjs [dir=_site] [port=4173]
import { createReadStream, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'

const root = resolve(process.argv[2] ?? '_site')
const port = Number(process.argv[3] ?? 4173)
const BASE = '/coco.v2/'
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.map': 'application/json',
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x')
  if (!url.pathname.startsWith(BASE)) { res.writeHead(302, { location: BASE }).end(); return }
  let file = join(root, normalize(decodeURIComponent(url.pathname.slice(BASE.length))))
  if (!file.startsWith(root)) { res.writeHead(403).end(); return }
  try { if (statSync(file).isDirectory()) file = join(file, 'index.html') } catch { /* 404 below */ }
  try {
    statSync(file)
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
    createReadStream(file).pipe(res)
  } catch { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found') }
}).listen(port, () => console.log(`serving ${root} at http://localhost:${port}${BASE}`))

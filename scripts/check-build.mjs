// Exercise the emitted service worker against the actual build with the network unavailable after install.
import { strict as assert } from 'node:assert'
import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const read = (path) => readFileSync('dist/' + path)
const page = read('index.html').toString()
assert(!page.includes('__SITE_URL__'))
const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])
assert.equal(new Set(ids).size, ids.length, 'Duplicate DOM id')
const launches = [...page.matchAll(/startup\/(\d+)x(\d+).png/g)]
for (const [, w, h] of launches) {
  const png = read('assets/startup/' + w + 'x' + h + '.png')
  assert.equal(png.readUInt32BE(16), Number(w))
  assert.equal(png.readUInt32BE(20), Number(h))
}
assert.equal(launches.length, 42)
const data = new Map()
const worker = {},
  names = ['tailhook-old', 'another-game']
const respond = async (url) => new Response(read(url === './' ? 'index.html' : url))
runInNewContext(read('sw.js').toString(), {
  Request: class {
    constructor(path, options) {
      this.url = path
      assert.equal(options.cache, 'no-cache')
    }
  },
  Response,
  self: { addEventListener: (type, fn) => (worker[type] = fn), skipWaiting() {}, clients: { claim() {} } },
  caches: {
    keys: async () => names.slice(),
    delete: async (name) => names.splice(names.indexOf(name), 1),
    open: async (name) => {
      names.push(name)
      return {
        addAll: async (requests) => {
          for (const req of requests) data.set(req.url, await respond(req.url))
        },
      }
    },
    match: async (req, opts) =>
      data.get(opts?.ignoreSearch && opts?.ignoreVary ? req.url.split('?')[0] : req.url)?.clone(),
  },
  fetch: async () => {
    throw new Error('offline')
  },
})
for (const stage of ['install', 'activate']) {
  let result
  worker[stage]({ waitUntil: (p) => (result = p) })
  await result
}
assert(names.includes('another-game') && !names.includes('tailhook-old'))
assert(![...data.keys()].some((k) => k.startsWith('assets/startup/')))
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile())
  .map((d) => d.parentPath.slice(5) + (d.parentPath === 'dist' ? '' : '/') + d.name)
for (const path of ['./', ...files.filter((p) => !p.startsWith('assets/startup/') && p !== 'sw.js')]) {
  let response
  worker.fetch({ request: { method: 'GET', url: path + '?touch=1' }, respondWith: (p) => (response = p) })
  const r = await response
  assert.ok(r?.ok, path)
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), read(path === './' ? 'index.html' : path))
}
console.log('Checked ' + launches.length + ' launch images and ' + data.size + ' offline responses.')

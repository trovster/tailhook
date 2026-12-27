import { execFileSync } from 'node:child_process'
const raster = (mark, size) => execFileSync('rsvg-convert', ['-w', String(size), 'brand/' + mark + '.svg'])
const save = (source, size, file) =>
  execFileSync('magick', ['png:-', '-strip', '-quality', '98', 'public/assets/ui/' + file], {
    input: raster(source, size),
  })
for (const [name, size] of [
  ['icon-512', 512],
  ['icon-192', 192],
  ['apple-touch-icon', 180],
  ['favicon-32', 32],
])
  save('icon', size, name + '.png')
save('logo', 1600, 'logo.webp')

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import './marks.mjs'

// Composite the original 3D scene render, game title and strapline.
const headline = readFileSync('brand/logo.svg', 'utf8').replace(
  '<svg ',
  '<svg x="58" y="117" width="518" height="133" ',
)
const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<linearGradient id="shade"><stop stop-color="#02152d" stop-opacity=".98"/><stop offset=".32" stop-color="#021931" stop-opacity=".79"/><stop offset=".65" stop-color="#031d3a" stop-opacity="0"/></linearGradient>
<rect width="1200" height="630" fill="url(#shade)"/>
${headline}
<text font-family="Arial" font-size="28" font-weight="bold" fill="#fffaf0" x="68" y="299">Find the deck. Catch the wire.</text>
</svg>`
const input = execFileSync('rsvg-convert', ['-w', '2400'], { input: overlay, maxBuffer: 4e6 })
execFileSync(
  'magick',
  [
    'brand/flight-deck.jpg',
    '-resize',
    '1200x630',
    '(',
    'png:-',
    '-resize',
    '1200x630',
    ')',
    '-composite',
    '-strip',
    '-quality',
    '91',
    'public/assets/img/og-image.jpg',
  ],
  { input },
)

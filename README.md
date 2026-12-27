![Tailhook. The Kestrel banks towards USS Atlas.](public/assets/img/og-image.jpg)

# Tailhook

> **Find the deck. Catch the wire.**

[![Play Tailhook](play-the-game.svg)](https://tailhook.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tailhook/)

Tailhook is a 3D carrier landing game. Pick a jet, a moving carrier and the wind, then fly the last mile of the approach. Each combination keeps its own best score in this browser.

## First landing

Choose the F-27 Kestrel, USS Atlas and Calm. Leave power at 50% to begin with. The aircraft starts high and to the right. Bank left for about a second and a half, then ease down for less than a second. Watch the arrows and make short corrections. The jet keeps moving as the controls return to centre.

Fly through the gates and aim just beyond the green lights at the stern. Straighten the wings before touchdown. The landing gear and hook are already down. Cross a cable with the hook to stop on deck. A landing is scored out of 1,000 for alignment, touchdown position, bank, speed and rate of descent.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Bank | A / D or ← / → | Drag the stick sideways |
| Climb / descend | W / S or ↑ / ↓ | Drag the stick up / down |
| Less / more power | Q / E | Hold − / + |
| Chase, nose or side view | C | Camera |
| Pause or resume | P or Escape | Pause or Resume |
| Restart | R | Circular arrow |
| Sound | M | Speaker |
| Full screen, where supported | F | Corners |

The Manta responds more slowly and the Shrike approaches faster. Atlas has four wires, Resolute has three and Éclipse only two. In stronger winds, allow room for sideways drift and a rising deck. Watch the vertical speed as you get close.

## Development

Use Node 24 or newer. Run `npm ci`, then `npm run dev`. Use `npm test` for the fixed-step approach simulations, unsuccessful landings and haptics tests.

Run `npm run startup` with Python 3 and Pillow installed, followed by `npm run build`. Run `node scripts/check-build.mjs` to check the startup images and exercise the generated service worker with a simulated offline connection. Use `npm run preview` for the built site. [The local Flock site](https://tailhook.test) serves the local `dist` directory and needs a fresh build after changes.

The production service worker caches the game after the first successful load on HTTPS or localhost. The Pages workflow generates the launch images and builds with the configured site URL. See [artwork notes](docs/artwork.md) for the icon and cover sources.

## How it works

- Three.js generates the aircraft, carrier, escorts, ocean and islands locally. The water shader samples a mirrored scene and moving noise gradients for surface normals, wave transmission, caustics and wake foam.
- A ray-marched sky is baked into a lighting cube on startup. Deck materials use normal and roughness maps. A depth pass adds ambient occlusion and marine haze before emissive bloom and tone mapping.
- Rapier integrates the aircraft forces, moving deck and contact patch at 120 Hz. A stability controller trims the descent and returns the bank to level. Cable crossing is measured at the hook. The arresting force is applied relative to the moving deck.
- The controls and handling are tuned for short arcade approaches. The aircraft and ships are fictional. This game is unsuitable for flight training.

# UTARsim

[Play UTARsim in your browser](https://tanjbmath.github.io/utarsim/)

Start with an operating university on the mapped terrain of Kampar, Perak. Explore the academic loop, lakes, sports grounds, hospital and student accommodation districts. Inspect a building or a walking student by clicking on it.

The first intake starts on Day 13. Look at **Overview** to find the limiting resource, then use **Build → Teaching Centre → North campus reserve** to expand teaching capacity. Place the building where the preview turns green. Set the clock to **12×** to see the site preparation, foundations, scaffolding, finishing work and opening. The dashboard updates the intake forecast and the running costs when the building opens. Saves are stored in the browser.

Left-drag or drag with one finger to move the map. Right-drag or use the rotate buttons to change the angle, and scroll or pinch to zoom. You can also drag on the minimap. **Places** opens the building directory and the maintenance, renovation, upgrade and demolition controls.

Open **People** to see representative students, lecturers, administrators, service workers and visitors on scheduled trips. Press **Play at 1×** to advance the clock. Select a coloured marker or use **Find a walker** to see their origin, destination, route and estimated arrival time. At street zoom, the markers resolve into walking characters. Active trips are reconstructed from the campus clock and available facilities when a save opens.

## Development

Requires Node.js 24 and npm. The stock map and models are included. The game makes no external data calls at runtime.

```sh
npm ci
npm test
npm run dev
npm run build
npm run preview
```

GitHub Actions runs the regression checks and builds the static site on pushes to `main`. GitHub Pages uses GitHub Actions as its publishing source. No server or account is needed to play.

The campus model and its known geographic approximations are described in [Map sources](docs/map-sources.md). The [asset register](public/ASSET-CREDITS.md) lists the reused models and their licences.

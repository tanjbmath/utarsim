# UTARsim

[Play UTARsim in your browser](https://tanjbmath.github.io/utarsim/)

Start with an operating university on the mapped terrain of Kampar, Perak. Explore the academic loop, lakes, sports grounds, hospital and student accommodation districts. Inspect a building or a walking student by clicking on it.

The first intake starts on Day 13. Look at **Overview** to find the limiting resource, then use **Build → Teaching Centre → North campus reserve** to expand teaching capacity. Place the building where the preview turns green. Set the clock to **12×** to see the site preparation, foundations, scaffolding, finishing work and opening. The dashboard updates the intake forecast and the running costs when the building opens. Saves are stored in the browser.

Drag to rotate, right drag to pan, and scroll to zoom. On touch screens, use one finger to rotate and two fingers to pan or zoom. Use the minimap and camera buttons to jump across the model. **Places** opens the building directory and the maintenance, renovation, upgrade and demolition controls.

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

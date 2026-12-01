# UTARsim

[Play UTARsim in your browser](https://tanjbmath.github.io/utarsim/)

Start with an operating university on the mapped terrain of Kampar, Perak. Explore the academic loop, lakes, sports grounds, hospital and student accommodation districts. Inspect a building or a walking student by clicking on it.

The first intake starts on Day 13. Look at **Overview** to find the limiting resource, then use **Build → Teaching Centre → North campus reserve** to expand teaching capacity. Place the building where the preview turns green. Use **»** to fast-forward through construction and pause to inspect its stages. The dashboard updates the intake forecast and running costs when the building opens. Saves are stored in the browser.

Left-drag or drag with one finger to move the map. Right-drag or use the rotate buttons to change the angle, and scroll or pinch to zoom. You can also drag on the minimap. **Places** opens the building directory and the maintenance, renovation, upgrade and demolition controls.

Open **People** to see representative students, lecturers, administrators, service workers and visitors on scheduled trips. At **1×**, walkers move at walking pace. **Find a walker** starts following a person, and **Play at 1×** resumes a paused trip. Selecting a coloured marker lets you inspect its route and choose **Follow walker**. Drag the map or select a faster clock setting to stop following. Active trips are reconstructed from the campus clock and available facilities when a save opens.

Use **Upgrade** in a building’s inspector to add a visible upper level. The site shows scaffolding, the frame of the new level, and exterior finishing. When it reopens, the new level and its higher capacity stay with the building, including after a reload.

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

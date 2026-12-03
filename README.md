# UTARsim

[Play UTARsim in your browser](https://utarsim.vercel.app/)

Manage an operating university on the mapped terrain of Kampar, Perak. The Modern Campus covers the university loop, nearby lakes and Westlake residences, with consolidated buildings and a redesigned walking network.

The first intake starts on Day 13. Select the cash balance for the intake forecast and daily finances. To expand teaching capacity, select **Build**, choose **Teaching Centre**, visit **North campus** and place the building where the preview turns green. Use **»** to advance construction. Capacity and running costs update when the centre opens.

Drag to pan, right-drag or use the rotate buttons to orbit, and scroll or pinch to zoom. Select a map marker or use **Places** to inspect a facility. Its single panel holds maintenance, renovation, upgrade and demolition. Projects temporarily close affected capacity and show construction stages in the world.

Select a citizen or use **People → Find a walker** to follow a scheduled trip. A pedestrian travels between an entrance, residence or facility and their destination. Drag the map to take over the camera. The clock starts at **1×** and can be paused with Space.

Saves stay in the browser on the site where they were created. If an original save is present on that site, **Settings → Open original save** loads its larger campus. The Modern Campus uses its own save.

## Development

Requires Node.js 24 and npm. The stock map and models are included. The game makes no external data calls at runtime.

```sh
npm ci
npm test
npm run dev
npm run build
npm run preview
```

Vercel deploys production from `main` in [the linked project](https://vercel.com/junbin89-1532/utarsim). It builds the static site into `dist`. GitHub Actions runs the tests and build for pushes to `main` and pull requests.

The campus model and its known geographic approximations are described in [Map sources](docs/map-sources.md). The [asset register](public/ASSET-CREDITS.md) lists the reused models and their licences.

# UTARsim

[Play UTARsim in your browser](https://tanjbmath.github.io/utarsim/)

Run an operating university on the mapped terrain of Kampar, Perak. Welcome incoming students, balance the daily budget, fund faculty research and develop the campus. All population, financial and performance figures are fictional game values.

## Playing

- **Overview** shows teaching and hostel utilisation, staff morale, the next intake and daily cash flow. Click the cash-flow row to see tuition, accommodation income and itemised expenses.
- **Build** offers teaching centres, residences, student commons and research institutes. Select a facility, choose empty campus land or jump to a reserve, inspect the full-size placement model and click a valid green footprint. Costs are charged immediately. Capacity and upkeep begin when construction finishes.
- **Facilities** lets you find, maintain, renovate, upgrade or demolish a building. Upgrades temporarily close the facility, then add a visible storey, 18% capacity and 12% upkeep. Demolition frees the site after clearance.
- **People** shows representative students, lecturers, administrators, service workers and visitors. Inspect or follow a traveller to see their name, activity, origin, destination and remaining travel time. The simulation reconstructs trips from the clock and operating facilities. Leased student bicycles use eligible streets and cycleways. Riders push bicycles along pedestrian links.
- **Policies** controls tuition, aid, staff support, research time, bicycle leases and faculty recruitment. The **Academics** section lets you develop specialist programmes and phase them out while existing cohorts finish. **Outcomes** tracks research, graduates and institutional prestige.

On touchscreens, drag with one finger to pan, twist two fingers to rotate, and pinch to zoom. With a mouse, drag to pan, right-drag to rotate, and scroll to zoom. The compass, zoom buttons, district selector and draggable regional map provide alternate controls. On small screens, use the minus button to collapse the management panel. Space pauses or resumes time. The fast-forward button runs at 720 simulated minutes per real second. Speed and campus progress are saved in this browser, including previous-version campus saves.

## First intake

The university starts with 2,470 students and RM 1.85 million. Day 13 is the first intake. A teaching centre can relieve the initial classroom shortage, but its opening can move the bottleneck to accommodation. Alternatively, keep a cash reserve and invest in staff support or targeted aid. Check projected enrolments and running costs before making a commitment.

Tuition follows enrolled cohorts. Housing fees follow occupied beds. Daily welfare funding and teaching load gradually affect morale and retention. Research needs operating labs, funded faculty time and staff capacity. Publications, teaching, student experience, employability, external recognition and staff welfare contribute to long-term prestige. Specialist admissions use the same overall campus capacity as the general intake.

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

Vacant land inside the mapped campus boundary and the expansion reserves supports development where the footprint and an access connection fit. During construction, crews pave the access spur from the existing network. Site crews also appear during upgrades, renovations and demolition. Work advances with the campus clock.

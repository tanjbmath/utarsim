# UTAR Simulation Game: Project Rules

**Mandatory first step:** Before planning or executing any task in this repo, read the shared handoff [tanjbmath/tanjb AGENTS.md](https://github.com/tanjbmath/tanjb/blob/main/AGENTS.md), then its mandatory links routing table and the matching links/*.md category file(s). Cite what applied in your plan/handoff.

## Mandatory reference-first asset and animation standard (JB, 2026-12-28)

Applies to every agent (including Codex Visual Agent, Milady, Asset, Gameplay and Performance agents) whenever creating or revising visual assets, 2D sprites/sprite sheets, 3D models/rigs, UI motion, character animation or VFX. This is a quality requirement for requested visual work, not permission to redesign existing functional architecture.

**Reference first, generate second.** Before generating or drawing anything, inspect the current project's approved art and animation contracts, then study at least two relevant high-quality examples from other games, animation demonstrations, or reputable asset libraries. Record source URLs, the specific qualities to learn (silhouette, pose, material, perspective, timing, easing, spacing, impacts, follow-through, readability), and the intended original adaptation. Prefer reusable existing project assets and suitable commercially cleared asset packs when appropriate. Verify licence, attribution and redistribution terms before importing/reusing anything; retain source and licence records. A visual reference is not permission to extract/copy proprietary characters, sprites, frames, textures, code or animations. Use original designs and independently authored motion. Do not substitute a reference screenshot or a generated concept for usable in-game assets.

**Apply the 12 principles of animation** (Frank Thomas and Ollie Johnston, *Disney Animation: The Illusion of Life*, 1981). Use all relevant principles as a production and review checklist, deliberately documenting any that do not fit a specific asset:

1. **Squash and stretch** — communicate force, flexibility and weight while preserving apparent volume; keep rigid materials appropriately rigid.
2. **Anticipation** — prepare the audience for an action with a readable wind-up or cue.
3. **Staging** — use clear silhouette, framing, lighting and priority so the intended action stands out at gameplay scale.
4. **Straight-ahead action and pose-to-pose** — establish key poses and timing first for controlled actions; use flowing sequential motion for organic effects where suitable.
5. **Follow-through and overlapping action** — let hair, clothing, accessories and debris settle naturally at different times after the main action.
6. **Slow in and slow out** — vary frame spacing or easing to avoid mechanically uniform movement; use deliberate sharp impact timing where appropriate.
7. **Arcs** — use convincing curved paths for organic motion, swings and jumps; preserve intentionally straight trajectories.
8. **Secondary action** — add supporting gestures and movement that reinforce personality without distracting from the main action.
9. **Timing** — choose duration, holds, spacing and rhythm to convey mass, speed, intent and impact; synchronize relevant sound and gameplay events.
10. **Exaggeration** — emphasize poses, reactions and effects for the intended style while retaining clear, consistent action and physical logic.
11. **Solid drawing** — maintain convincing volume, balance, perspective, proportions and consistent model sheets; align sprites with the game's camera and ground contact.
12. **Appeal** — give characters and objects readable, expressive and distinctive shapes, personality and cohesive visual design.

**Production and QA:** Plan key poses (idle, anticipation, action, impact, recovery, and loop/transition as applicable), frame spacing, pivots, directions and effects before generation. Keep identity, scale, camera angle, ground contact, transparency, atlas layout and animation event alignment consistent. For static assets apply relevant design principles, particularly staging, solid drawing, silhouette and appeal. Review full-speed and frame-by-frame, at the actual game camera and mobile size; check smoothness, readability, interaction timing, clipping, texture/geometry budget and worst-case frame time. Use matched actual in-game previews before/after when revising existing visuals. Prefer efficient sprite atlases, shared assets, pooled effects and measured mobile performance rather than excessive frames or effects. Preserve gameplay, save data, controls, event semantics and other existing architecture unless JB explicitly asks to change them. Keep this rule in project handoffs and any corresponding asset-production instructions.

## Scope and working instructions

- These rules apply throughout this repository. Read this file before planning or changing the game, and read any applicable instructions in subdirectories.
- Preserve existing project instructions and user work when extending the repository. Keep future instructions consistent with these project rules; flag unresolved conflicts rather than silently discarding requirements.
- Treat the requirements below as the agreed product direction. Clearly distinguish implemented features, planned features, assumptions, and verified facts.
- The repository was empty when these rules were established. No engine, language, framework, build commands, or test runner has been selected yet. Inspect the current repository before choosing tools or documenting commands; do not invent working commands or claim unperformed checks.

## Core concept and player role

- Build a university management and campus redevelopment simulation based on UTAR Kampar. The player acts as university president, inheriting and improving an operating university.
- Start with existing students, staff, buildings, operating funds, income, and expenses. Initial financial and population values are fictional game data, clearly identified as such.
- Connect academics, finance, staffing, student life, infrastructure, research, and accommodation through understandable cause and effect.
- Support different long-term strategies and visibly different universities emerging from the same starting campus.
- Prioritise intuitive, enjoyable university management with meaningful choices and manageable complexity. Use policy-level decisions, sensible defaults, summaries, and optional detail to avoid excessive individual micromanagement.

## Primary gameplay objective and economic growth loop

- The central objective of UTARSim is to attract students to enrol at UTAR, earn sustainable university revenue, reinvest in facilities, research, and staff welfare, improve the quality and reputation of the institution, and ultimately develop UTAR into a prestigious world-class university. This objective takes precedence over treating construction or cash accumulation as ends in themselves.
- The recurring loop is: attract applicants → enrol students within sustainable capacity → collect tuition and other legitimate income → allocate operating budgets and reinvest surpluses → improve education, facilities, research, staff welfare and student outcomes → earn prestige and attract future applicants and opportunities.
- Every major system must support this loop directly or indirectly, expose understandable cause and effect, and give players meaningful alternatives. Construction alone must not automatically generate demand, academic quality, or prestige.
- Keep institutional success distinct from profit maximisation: affordability, access, educational quality, graduate outcomes, staff welfare, and financial sustainability must remain meaningful. Surplus cash is an enabling resource, not a prestige score.

## Student recruitment, intake, progression, and graduation

- Simulate periodic intakes, applicant demand, enrolment conversion, continuing cohorts, retention, graduation and withdrawals. Do not repeatedly count existing students as new enrolments or assume applications automatically become paid enrolments.
- Recruitment must respond to programme availability, tuition affordability, scholarships, teaching quality, campus and hostel facilities, student experience, graduate employability, research reputation, marketing and institutional prestige. International and postgraduate demand may have distinct requirements.
- Separate prospective demand, offered/accepted places, actual enrolment, and continuing student population. Make missed enrolment opportunities and the reasons for them visible.
- Calculate sustainable intake using programme-specific teaching space, qualified staff, student services and accommodation demand where applicable. Do not equate bed count with total student capacity. If existing capacity falls below demand, show the shortage and consequences rather than silently deleting enrolled students.
- Model academic progression and graduation over meaningful in-game time. Retention, successful completion and graduate employability should influence future reputation and applicant demand.
- Show the next intake, forecast demand and capacity, and explain the most important recruitment bottlenecks. Marketing and scholarships have real costs and cannot guarantee unlimited demand.

## University finances and reinvestment

- Tuition from enrolled students is the principal recurring revenue source. Other defined sources may include accommodation fees, research grants, donations, alumni and industry contributions, and campus commercial services.
- Account for recurring salaries, welfare, utilities, maintenance, research, scholarships, student activities and service costs separately from capital construction and redevelopment. Show cash balance, recurring income, expenditure, operating surplus/deficit and projected affordability.
- Use a consistent accounting period and transaction rules; prevent duplicate revenue or expenditure from simulation ticks, construction state changes, or save/load. Grants with specific purposes must not be treated as unrestricted income when restrictions are modelled.
- Enable deliberate reinvestment through institutional budgets and facility/programme investments. Warn about affordability and future recurring commitments; do not allow unbounded free construction, automatic cash multiplication or hidden income.
- Provide clear warnings and reasonable recovery opportunities when finances deteriorate. Keep financial figures fictional game values, not claims about UTAR's actual accounts.

## Academic programmes and student outcomes

- Allow players to introduce, expand, or phase out academic programmes. Respect existing enrolled cohorts during phase-outs and provide clear teach-out consequences.
- Programme definitions must specify staffing expertise, facilities, capacity, development time and simplified accreditation/readiness requirements. Examples include foundation, business, engineering, computing, medicine and postgraduate study, with differing requirements rather than cosmetic labels.
- Academic quality depends on qualified staffing, manageable teaching loads, functioning teaching facilities, relevant resources and academic support. More enrolments or new buildings alone must not guarantee better outcomes.
- Model student satisfaction, retention, academic completion and graduate employability. Industry partnerships, internships and career support may improve graduate outcomes. Keep these outcomes consequential for recruitment and prestige.

## Staff management and welfare

- Make staff welfare a core system. Track staffing capacity, expertise, teaching and research workload, satisfaction, development and retention at useful aggregate levels.
- Provide policy-level controls for hiring, salaries, increments, bonuses, professional development, welfare/medical benefits, office and recreational facilities, administrative support, and teaching/research allocation where appropriate.
- Excessive workload, inadequate staffing or poor welfare should progressively reduce morale, teaching and research productivity and retention. Resignations and hiring constraints must have visible consequences and recovery options.
- Investments in staff welfare should improve the working environment and retention over time, while creating real recurring costs. Avoid pay-to-maximise or instantly reversible morale exploits.
- Avoid mandatory per-lecturer micromanagement. Use sensible defaults, department or university policies, optional inspection and clear alerts.

## Research, innovation and partnerships

- Research is a long-term progression pillar, advancing from smaller research projects and publications to established centres, postgraduate supervision, external grants, innovation, patents and international collaborations.
- Research outcomes must require suitable staff expertise, funding, operational facilities and allocated research time. Building laboratories or spending money alone must not automatically yield outputs or prestige.
- Model research progress and outcomes over time, including competition for external grants and opportunities where useful. Research commitments should compete with teaching time and operational budgets without making either mission dispensable.
- Research performance and successful partnerships should support reputation, postgraduate recruitment, future funding and collaboration opportunities. Balance these benefits against costs and uncertainty.

## University prestige and long-term progression

- Prestige is earned through sustained institutional performance, not raw cash, construction count or a simple experience bar. Use a transparent multidimensional system incorporating teaching quality, research performance, graduate employability, student experience, industry/international recognition and staff development/welfare.
- Initial illustrative prestige weights for playtesting are teaching 25%, research 25%, graduate employability 20%, student experience 15%, industry/international recognition 10%, and staff development/welfare 5%. These are provisional game-balancing parameters, not real ranking methodology. Keep all weights, thresholds and scaling configurable; validate through playtests and adjust where justified.
- Prestige should change at a credible pace, reflect sustained improvements or deterioration, and not be instantly purchasable. Prevent a single high metric from trivially masking severe institutional deficiencies; maintain meaningful minimum standards for the highest milestones.
- Proposed progression stages are financially sustainable university, university of choice, nationally recognised university, internationally recognised university, and world-class university. Treat stage names and numerical thresholds as fictional gameplay, not an assertion of actual UTAR status or real rankings.
- Milestones should unlock appropriate opportunities: broader applicant pools, talented staff, research grants, partnerships and advanced academic programmes. Achieving world-class status must not end play; maintaining excellence and pursuing alternative strategies remain meaningful.

## Dynamic events and gameplay pacing

- Introduce occasional relevant opportunities and challenges, including sponsorships, research grants, exceptional hires, application surges, competitions, alumni donations, welfare requests and facility breakdowns. Choices must have understandable consequences rather than arbitrary rewards or punishments.
- Maintain meaningful short-, medium- and long-term goals. Avoid excessive notifications, repetitive chores, mandatory micromanagement or events that constantly interrupt planning.
- Provide pause, normal speed and accelerated simulation controls. Time-dependent systems must use a consistent simulation clock and remain correct across pause, speed changes and save/load.
- Balance the positive recruitment/reinvestment loop with finite demand, capacity constraints, recurring expenses, diminishing returns and delays. Avoid unchecked exponential income or prestige growth and dominant one-click strategies.
- Over-enrolment, understaffing, deferred maintenance and excessive spending must create visible trade-offs; players should have viable recovery paths. No single strategy should be required for success.

## Actual Kampar terrain and connected playable area

- Base the initial map on the actual terrain and geographical layout of UTAR Kampar. Preserve recognisable landforms, elevation changes, major water features, greenery, campus organisation, and circulation.
- Do not substitute a generic flat campus or random building layout for the actual campus geography.
- Verify terrain, building locations, roads, paths, water features, and hostel-area connections against reliable maps, elevation data, official material, or authorised references before presenting them as geographically accurate.
- Record geographic sources, access dates, usage terms, scale, and deliberate simplifications alongside map data. Mark provisional layouts and uncertain boundaries explicitly.
- Stylisation and modest scale compression are allowed for readability and performance, while preserving the real spatial relationships and terrain character.
- Treat the actual UTAR Kampar campus and surrounding hostel area as the geographic reference for the starting map: reproduce relative elevations, slopes, hills, lakes, shorelines, roads and building relationships as closely as practical using verified elevation and map data. Stylised buildings and landscaping do not justify flattening or rearranging the underlying geography.
- Deliberately extend the playable land beyond the existing developed footprint, including generous expansion areas around both the academic campus and hostel zones. Preserve the recognisable real-world core; distinguish added or enlarged fictional development land in map documentation rather than presenting it as real university property. Design the extended boundary and terrain together from the beginning so later expansion is not constrained by the initial buildings.
- Include the main academic campus and surrounding student hostel/accommodation area outside the physical campus in one continuous, connected playable world. Hostel management must not be reduced to isolated scenery or a disconnected map.
- Include the roads, pedestrian access, transport links, and supporting amenities that make the accommodation area part of the university ecosystem. Verify the exact extent and connections before finalising the map.
- Playable management of surrounding accommodation is a simulation design choice; do not imply real university ownership of private properties.
- Preserve major lakes and natural terrain elevation initially. Keep the initial playable boundary fixed around both campus and accommodation zones. Roads, paths, trees, gardens, and building sites may be redeveloped subject to placement and access rules.

## Functional starting university and redevelopment

- Every new game begins with a recognisable, functioning university, rather than empty land.
- Provide operational academic and administrative facilities, teaching spaces, library resources, laboratories, food services, student activity facilities, sports/recreation, parking/access, security, and accommodation as appropriate to the verified starting layout.
- Initial buildings must participate in the simulation: capacities, staffing or service requirements, condition, maintenance, costs, and effects must be real gameplay data rather than decorative labels.
- Both pre-existing and newly built manageable buildings must support keeping/maintaining, renovation, upgrading, demolition, and replacement. Do not permanently lock initial buildings against redevelopment.
- Make each action and its consequences visible in the building panel: function, operational state, capacity, condition, upgrade level, costs, duration, and any temporary loss of service.
- Construction and major redevelopment require money and in-game time, with readable progress and operational states.
- Construction progress must be visibly represented in the 3D campus itself, not only by a timer or progress bar. Newly placed buildings should progress through a prepared/fenced site, foundations, partially constructed structure with visible scaffolding, exterior/finishing work, and a completed operational building. Use suitable construction equipment, materials and safety barriers as appropriate to the building scale; prefer verified CC0 construction assets and reusable stage models.
- Tie visible construction stages and progress percentages to the actual simulation clock and building lifecycle. The stage must advance consistently at normal or accelerated speed, remain unchanged while paused, and restore correctly from saves. Construction visuals must disappear when no longer applicable; incomplete buildings must not provide completed capacity or services.
- Major upgrades, renovations and demolition should also have appropriate visible work-in-progress states (e.g. scaffolding, temporary barriers, demolition/clearance), with the existing building and any temporarily closed services represented accurately. Stage durations and assets may vary by building type, but a completed model must never appear instantly when construction begins.
- Demolition removes the building's capacity and services, affects finances and welfare as relevant, and releases its site for valid reuse. Never retain hidden benefits from a demolished or closed building.
- Apply renovation and upgrade downtime consistently. Completed upgrades must produce the advertised changes without duplicating capacity, income, or expenses.
- Continue university operations during construction. Players must be able to see shortages and stage replacements to manage disruption.

## Vacant land and construction

- Include sufficient genuinely vacant, buildable land around the developed campus and accommodation zones for meaningful long-term expansion.
- Reserve substantial connected, accessible and terrain-suitable empty land for future faculty buildings, research centres, hostels, services and other facilities. Verify that representative large building footprints and access roads fit in multiple expansion areas; decorative open space or unusable slopes do not count as buildable reserves. Keep these areas available from the start, subject to normal construction costs and placement constraints.
- Allow new academic buildings, research centres, hostels, student services, recreation, roads, paths, and landscaping, including multiple buildings of a type where useful.
- Support flexible placement, such as a grid, rather than limiting all construction to a small set of predetermined empty plots.
- Validate building footprints, collisions, terrain/slope suitability, water/protected areas, playable boundaries, access, and affordability before placement.
- Clearly distinguish buildable land, protected terrain, occupied land, and unavailable space. Explain placement failures in plain language.
- Demolished sites must become usable again when clearance is complete and placement conditions are met. Preserve vacant space for players who choose phased growth.

## Accommodation as a core management system

- Start the connected hostel area with functional pre-existing accommodation buildings. Allow maintenance, renovation, upgrades, demolition, replacement, and additional hostel construction.
- Track bed capacity, occupancy/demand, quality, condition, maintenance and operating costs, and access to campus. Represent safety, amenities, room type/density, and upgrade level where they support useful choices.
- Accommodation capacity must influence the number of students the university can realistically support, especially students needing housing. Model housing demand explicitly; do not assume every enrolled student requires a hostel bed.
- Connect housing availability, quality, and travel convenience to recruitment, satisfaction, retention, welfare, and university attractiveness.
- Balance student intake against teaching capacity, staffing, services, and accommodation demand. Keep these constraints visible rather than treating beds as the only enrolment limit.
- Demolition or closure must reduce usable beds immediately when service stops, reveal any housing shortage, and apply the resulting satisfaction, intake, and financial consequences.
- Upgrades can temporarily close beds, then improve quality, efficiency, or capacity according to their defined data. Make costs, downtime, and benefits clear before the action.
- Expose the trade-offs between academic expansion, accommodation, recreation, amenities, density, and vacant land. Any off-campus alternatives must be explicitly modelled rather than silently supplying unlimited housing.

## Living campus: people, movement, traffic and transport

- A visibly living campus is a core gameplay requirement, inspired by the observable guest movement in RollerCoaster Tycoon. Show animated students, lecturers, administrative staff, service workers and visitors actively moving through the 3D campus and connected hostel area. Population growth, time of day, academic schedules and facility activity must produce noticeable changes in crowd density and movement.
- Give visible people meaningful origins, destinations and activity states derived from the simulation: travelling from accommodation or campus entrances to lectures, offices, laboratories, libraries, cafeterias, recreation, events, transport stops and back. Use role-appropriate daily routines and staggered schedules, not random wandering as a substitute for functional movement. Represent entry, activity inside facilities and exit coherently; do not require fully rendered interiors for every activity.
- Support walking, bicycles, motorcycles, private cars, buses/shuttles and campus buggies, with appropriate models and movement behaviours for each. Use actual verified initial campus transport infrastructure where available; fictional additional services are permitted as player development options, not claims about real UTAR operations.
- Use connected, mode-appropriate pedestrian paths, bicycle routes, roads, crossings, stops, building entrances and parking areas. Routes must follow terrain elevation and avoid lakes, buildings, fences, construction hazards and inaccessible areas. Keep movement smooth, directionally correct and free of persistent clipping, teleportation, unrealistic crowd overlap and off-road shortcuts; apply suitable local avoidance and queuing.
- Model passenger trips coherently: walkers reach stops and board/alight, buses and buggies follow service routes and stop sequences, cars and motorcycles arrive and use available parking where applicable, and cyclists use suitable routes and parking. Vehicle capacity, queues, journey times, service frequency and parking occupancy must correspond to simulation state without duplicating people or vehicles.
- Let players develop and modify roads, paths, crossings, bicycle infrastructure, parking, shuttle/bus stops, service routes and buggy services. Support intuitive policy-level controls such as service frequency and fleet size, with sensible automatic defaults instead of requiring individual vehicle or traveller micromanagement.
- Represent peak periods (arrivals, departures, class changes and meal times), travel between campus and hostels, quieter periods and congestion. Travel convenience, waiting time, safety, accessibility and crowding should affect student and staff satisfaction, punctuality and university attractiveness; transport facilities and services must have meaningful construction and operating costs.
- Update routing whenever roads, pathways, entrances, buildings or transport stops are constructed, closed, upgraded, demolished or replaced. Affected travellers must find valid alternative routes or enter a clearly represented waiting/unreachable state. Surface actionable access problems to the player; do not let inaccessible buildings silently operate as if connected. Protect pedestrians from active works and keep emergency/service access in the placement and connectivity rules where modelled.
- Make individual visible people and vehicles inspectable at useful zoom levels, with lightweight information such as role, current activity, destination or service route. Aggregate crowd and transport information in optional overlays/panels (e.g. pedestrian flow, congestion, stop demand, parking usage and connectivity); preserve the clean default campus view.
- Keep all movement grounded in the same authoritative population, schedules, facility occupancy and transport demand as the management simulation. Representative agents or cohorts are acceptable for performance, provided visual density remains proportional to actual activity and aggregate counts and outcomes remain correct. Do not claim a one-to-one rendering of all students unless implemented and verified.
- Use scalable navigation and rendering: cached or shared routes, incremental route invalidation, bounded pathfinding work, spatial partitioning, pooled or instanced models, animation LOD and distance-based visual detail where appropriate. Avoid recalculating every traveller's path every frame or requiring one expensive simulation/render entity per enrolled student. Movement visuals must not alter economic or academic outcomes based on camera position, zoom or frame rate.
- Tie schedules, movement, waiting and transport service progression to the common simulation clock. Pause and speed changes must remain coherent; saves must restore consistent trips, occupancy, routes and transport state or reconstruct equivalent valid visual agents without creating duplicate passengers or changing aggregate outcomes.

## Visual direction, assets, and typography

- Use a cohesive, stylised low-poly 3D visual direction with friendly characters, balanced vibrant colours, readable building silhouettes, and a rotatable isometric management camera.
- Follow an asset-first workflow: inspect suitable existing CC0 assets before creating bespoke models, textures, props, or animations. Kenney, KayKit, and Quaternius are candidate sources, not blanket guarantees of licensing.
- Verify the licence of each specific asset pack and file before inclusion. Keep an asset register with creator, source URL, pack/version, licence evidence, modifications, and required notices.
- Prefer verified CC0 assets. If no suitable CC0 asset exists, document the gap and propose a compatible alternative; never silently add assets with unknown or incompatible terms.
- Harmonise proportions, palette, materials, lighting, and scale across packs. Geography and functional readability take priority over using an asset unchanged.
- Use the KayKit banner typography aesthetic for the game title, major headings, building labels, and primary buttons: bold, rounded, chunky, playful lettering.
- Verify the exact font used in the intended KayKit banner reference and its separate font licence before bundling or claiming an exact match. A pack's CC0 model licence does not establish the licence of its promotional lettering.
- If the exact typeface is unavailable or unsuitable, use a documented, properly licensed visual equivalent and identify it as an approximation.
- Use a clean, highly readable companion font for body text, tooltips, dashboard statistics, financial values, and dense information. Maintain contrast and readability at supported UI scales.
- Verify permission and applicable usage terms before shipping official UTAR logos or other protected branding; do not imply official endorsement.

## Intuitive management and interface

- Make the core loop clear: assess needs, plan budgets and capacity, build or redevelop, operate, observe outcomes, and adjust.
- Present money, cash flow, student population, teaching capacity, housing availability, satisfaction, staffing, condition, and alerts in understandable dashboards.
- Use consistent selection, camera controls, building panels, construction previews, and action feedback. Explain costs, benefits, downtime, and capacity effects before consequential decisions.
- Add clear confirmation for demolition and similarly consequential in-game actions, showing the affected services and capacity.
- Provide readable tooltips, contextual guidance, and actionable alerts. Show why a result occurred and what the player can do about it.
- Keep detailed controls optional and use accessible defaults. Do not expose development or implementation details in player-facing flows.

- Include dashboard forecasts for upcoming intakes, applicant demand versus capacity, net operating result, staff welfare and workload, research progress, graduate outcomes, prestige components and actionable bottlenecks. Use progressive disclosure rather than overwhelming the player.

## Architecture, performance, and operating costs

- Keep simulation state and rules separate from rendering, interface, and asset loading. Use modular systems and data-driven building definitions, costs, capacities, upgrades, and balancing values.
- Maintain a consistent simulation clock and explicit building lifecycle states. Keep capacity, occupancy, finances, and service calculations traceable and reproducible for debugging.
- Preserve player saves and existing data. Version save formats, provide migrations for changes, and avoid destructive resets without explicit user direction.
- Plan for growing campuses, larger student populations, and expanded hostel areas. Profile representative gameplay before optimising; use appropriate asset reuse, instancing, level of detail, and bounded simulation work.
- Prioritise minimal recurring operating costs. Prefer local simulation and static distribution where practical; introduce paid services or recurring infrastructure only for a justified product need and document their costs.

## Development and verification rules

- Inspect the current implementation, instructions, documentation, dependencies, and repository status before editing. Preserve unrelated changes and keep work focused on the requested scope.
- Implement complete, reviewable increments. Do not present mocked metrics, decorative facilities, or disconnected controls as working simulation features.
- Document actual setup, run, build, and verification commands once the stack is selected. Keep them aligned with the repository and continuous integration.
- Run the relevant available checks for each change: formatting/lint, type checks, automated tests, and production builds where configured and applicable. Report exact checks and outcomes, including anything unavailable, skipped, or failing.
- Add meaningful regression coverage for changed simulation behaviour and bug fixes. Prioritise finances, capacity accounting, housing demand, building lifecycle, placement validity, and save/load integrity; avoid tests that merely repeat implementation details.
- For gameplay changes, manually exercise the affected flow in a running build. Verify new-game functionality, construction, upgrades, demolition/replacement, vacant-land placement, connected hostel access, capacity consequences, and save/load as relevant.
- For visual or UI changes, inspect the rendered result at supported sizes, camera angles, and UI scales. Check typography, readability, selection feedback, construction previews, and asset consistency.
- Before accepting the initial map, compare its topography, lake shapes, major roads and spatial relationships against the documented real-world references, and verify usable expansion space around both zones with representative building placements. Test construction stages visually and against lifecycle state, including pause/speed changes, save/load, completion, renovations and site clearance.
- Check representative performance when changing map scale, assets, population, rendering, or simulation workload. Record the tested scenario and observed limitations.
- For documentation-only changes, review requirement coverage, preservation of instructions, Markdown structure, and whitespace; a game build is unnecessary unless documentation tooling or other applicable instructions require it.
- Before committing, review the diff and confirm only intended files are included. Verify the actual default branch rather than assuming its name.
- After an authorised commit or push, verify the remote branch head and committed file contents. Report the commit identifier, branch, scope, checks, and any unresolved issues truthfully.

- Add regression coverage for cohort/intake accounting, tuition and recurring costs, staff workload and retention, research progress, prestige calculation, progression thresholds, and pause/speed/save consistency. Test the complete recruitment → revenue → reinvestment → outcomes → reputation feedback loop and representative oversupply, overcrowding and financial recovery scenarios. Use playtests to validate pacing and balance; do not claim balance is proven by unit tests alone.

- Add regression and rendered-game checks for pedestrian and vehicle navigation, hostel-to-campus trips, terrain alignment, building entrances, boarding and alighting, parking/queue accounting, route connectivity and rerouting after construction or demolition, peak-period congestion, pause/speed changes and save/load. Profile representative high-enrolment campus scenarios with multiple transport modes and verify that visual agent scaling does not change authoritative population or management outcomes.

## Known verification gaps

- Exact terrain contours, initial building positions, playable hostel boundaries, land availability, and geographic data usage terms remain to be verified before map implementation.
- The exact KayKit banner typeface and its licence remain to be verified before font implementation.
- Specific asset licences and any official UTAR branding permissions must be established for the material actually used.
- These are implementation prerequisites, not claims that the map, assets, game systems, or permissions have already been completed.

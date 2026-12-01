# UTAR Simulation Game: Project Rules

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

## Actual Kampar terrain and connected playable area

- Base the initial map on the actual terrain and geographical layout of UTAR Kampar. Preserve recognisable landforms, elevation changes, major water features, greenery, campus organisation, and circulation.
- Do not substitute a generic flat campus or random building layout for the actual campus geography.
- Verify terrain, building locations, roads, paths, water features, and hostel-area connections against reliable maps, elevation data, official material, or authorised references before presenting them as geographically accurate.
- Record geographic sources, access dates, usage terms, scale, and deliberate simplifications alongside map data. Mark provisional layouts and uncertain boundaries explicitly.
- Stylisation and modest scale compression are allowed for readability and performance, while preserving the real spatial relationships and terrain character.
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
- Demolition removes the building's capacity and services, affects finances and welfare as relevant, and releases its site for valid reuse. Never retain hidden benefits from a demolished or closed building.
- Apply renovation and upgrade downtime consistently. Completed upgrades must produce the advertised changes without duplicating capacity, income, or expenses.
- Continue university operations during construction. Players must be able to see shortages and stage replacements to manage disruption.

## Vacant land and construction

- Include sufficient genuinely vacant, buildable land around the developed campus and accommodation zones for meaningful long-term expansion.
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
- Check representative performance when changing map scale, assets, population, rendering, or simulation workload. Record the tested scenario and observed limitations.
- For documentation-only changes, review requirement coverage, preservation of instructions, Markdown structure, and whitespace; a game build is unnecessary unless documentation tooling or other applicable instructions require it.
- Before committing, review the diff and confirm only intended files are included. Verify the actual default branch rather than assuming its name.
- After an authorised commit or push, verify the remote branch head and committed file contents. Report the commit identifier, branch, scope, checks, and any unresolved issues truthfully.

## Known verification gaps

- Exact terrain contours, initial building positions, playable hostel boundaries, land availability, and geographic data usage terms remain to be verified before map implementation.
- The exact KayKit banner typeface and its licence remain to be verified before font implementation.
- Specific asset licences and any official UTAR branding permissions must be established for the material actually used.
- These are implementation prerequisites, not claims that the map, assets, game systems, or permissions have already been completed.

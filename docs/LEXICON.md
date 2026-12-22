# Lexicon ledger

For every term in the brief: **In** (there is something to point to), **Partial** (a weaker form is there), or **Cut** (with a one-line reason). This is a self-assessment; no outside specialist has checked it.

## 1. Pitch
**In:** core loop, meta loop (forks, New Game conditions), moment-to-moment gameplay, second-to-second feel, game pillars, player fantasy, ludonarrative harmony, MDA, hook, USP, verbs, agency, autonomy, intrinsic motivation, emergent gameplay, systemic design, possibility space, orthogonal mechanics, depth versus complexity, elegance, meaningful choice, player expression, high concept, scope discipline, kill your darlings.
**Partial:** mastery and flow channel (designed for, not measured with people), one-more-turn effect (untested on people), tone bible (tone is consistent but not written down), vertical slice quality.

## 2. Feel
**In:** friction, tension and release, difficulty curve, sawtooth pacing (day and season cycles), dramatic arc, loss aversion, anticipation (forecasts), payoff, power curve, downtime, breather beat (quiet days after a crisis), intensity ramp, respect for the player's time, no dark patterns, compulsion without exploitation.
**Partial:** interest curve, peak-end rule, sunk cost, near miss (flare and hearth heart make them possible), catharsis, power fantasy, cognitive load, decision density, analysis paralysis, aha moment, delight, surprise. All need human playtests to confirm.

## 3. Economy
**In:** sources, sinks, faucets, drains, converters, traders (pedlar), stocks and flows, throughput, latency, buffer, backpressure, bottleneck, critical path, starvation, overproduction, input-output ratio, cycle time, utilisation, supply chain, logistics network, hauling, routing, last-mile delivery, priority queue, warehouse, saturation, diminishing returns, economies of scale, opportunity cost, S-curve, upkeep (lamp fuel, meals), decay, spoilage, scarcity, substitution, vertical integration, comparative advantage, positive feedback loop, negative feedback loop, snowballing, exchange rate (barter), yield, tier gating, build order, tempo, timing window, tech rush, economic boom, greed versus safety, pinch point, resource node, depletion, regrowth, crafting recipe, dependency graph.
**Partial:** deadlock (bootstrap loops exist; the dregs rule prevents permanent ones), exponential growth, rubber-banding (the director eases off a struggling town).
**Cut:** rally point (Wicks take posts automatically, so there is nothing to rally to), inflation and currency (barter only), runaway leader (no opponent).

## 4. Tech tree
**In:** directed acyclic graph, prerequisite, hard gate, unlock cadence, keystone, capstone, branching, convergence, mutual exclusivity, tier, era, breakpoint, power spike, synergy, combo, build diversity, archetype, sidegrade, horizontal progression, vertical progression, foreshadowing, fog of knowledge, blueprint, milestone, theorycrafting, min-maxing, eureka moment (lessons granted by discoveries).
**Partial:** soft gate, tech debt (old layouts need reworking), metagame; dominant strategy, trap option and false choice are what we try to avoid, and the bot data does not yet prove we did.
**Cut:** respec (forks are meant to be permanent), prototype (a building is either known or not).

## 5. Disclosure
**In:** onboarding, FTUE, scaffolding, just-in-time teaching, contextual prompt, affordance, signifier, mental model, chunking, progressive disclosure, spatial UI (badges over buildings), information hierarchy, glanceability, command card (selection panel), hotkey, control group, drag select, build ghost, snapping, undo, toast, microcopy, gating, breadcrumbing, golden path.
**Partial:** Hick's law and Fitts's law (categories, large buttons; not measured), diegetic UI (night-tide dial), visual noise (late game is busy), alert priority, empty state, skill floor, skill ceiling, kishōtenketsu.
**Cut:** tooltip nesting and radial menu (one-level tooltips and a flat build tray are easier to read).

## 6. Pressure
**In:** fail state, lose condition, death spiral, cascading failure, recovery mechanic, comeback mechanic, risk versus reward, telegraphing, input and output randomness, variance, AI director, storyteller, threat budget, escalation, attrition, war of attrition against nature, resilience, redundancy, single point of failure, safety margin, triage, soft counter, turtling, overextension, doom clock (the sinking sun), checkpoint, permadeath (Wicks), stalemate and unwinnable state (designed out), dynamic difficulty, assist options (pressure setting).
**Partial:** bad-luck protection (no crisis repeats back to back), hard counter.
**Cut:** ironman (a save-reload ban adds little to a five-hour solo game), pity timer (crisis choice is not a drop roll). Softlock and hardlock are defects to avoid, not features.

## 7. World
**In:** fog of war, shroud, point of interest, landmark, weenie, biome, heightmap, scatter, set dressing, traversal, chokepoint, choke, expansion site, neutral camp (discoveries with characters), easter egg, environmental storytelling, breadcrumb, critical path, golden path, off-path reward, seed, procedural generation with authored constraints, wear and tear (worn paths), world state, reactive world, flora, fauna (moths), ambient life, codex, barks, flavour text.
**Partial:** line of sight (reveal radius, no occlusion), sightline, vista, composition, leading lines, negative space, handcrafted feel, ecology, vignette, metrics.
**Cut:** erosion (heights are shaped directly), greyboxing (a process step with nothing to ship).

## 8. Controls and feel
**In:** game feel, responsiveness, easing, squash and stretch, secondary motion (flame lean and flicker), screen shake, idle animation, fidget, locomotion, foot sliding (avoided: stride follows distance), flow field, pathfinding, formation (group move spreads out), selection circle, decal, marquee select, shift-queue, smart cast (contextual right click), edge pan, zoom to cursor, camera dolly, dead zone (click versus drag), crisp, snappy.
**Partial:** juice, input latency (orders apply on the next frame; not instrumented), anticipation, follow-through, overlapping action, impact frame, weighty, chunky, tactile, haptics of the mouse.
**Cut:** input buffering (orders apply at once), smear, hit-stop (no impacts to freeze), blend tree and root motion (animation is procedural), steering, flocking, separation, local avoidance, unit collision (Wicks pass through each other so hauling never jams), attack-move equivalent (no combat).

## 9. Art
**In:** style guide (shared palette code), silhouette, shape language, primary-secondary-tertiary forms, proportion, exaggeration, visual hierarchy, value structure, colour script (day and season keys), complementary accent, low-poly, triangle budget, chamfer, bevel, hard edge, vertex colour, vertex animation, detail map, tiling, mipmapping, trilinear and bilinear filtering, anisotropic filtering, billboard (particles), modular kit, kitbash, hero asset (Hearth, Dawnwell), prop, diorama appeal.
**Partial:** art bible, triadic palette, saturation control, topology, edge flow, smoothing groups, texel density, matte backdrop, turntable quality.
**Cut:** UV unwrap, texture atlas, trim sheet, alpha cutout (colour is per vertex), impostor, LOD, HLOD (models are already tiny), skybox (the camera never sees the sky), rigging, skinning, bone count, morph target (Wicks are animated as rigid parts).

## 10. Lighting
**In:** key light, fill light, rim light, bounce light (ground colour), practical lights, motivated lighting, directional light, point light, hemisphere light, ambient light, sky light, light falloff, attenuation, colour temperature, warm-cool contrast, silhouette lighting, backlight, golden hour, blue hour, overcast (storms), atmospheric perspective, aerial haze, emissive, exposure and tone mapping (a soft shoulder), filmic curve, colour grading, vignette, shadow map, shadow bias, soft shadow.
**Partial:** kicker, three-point lighting, inverse-square (a shaped falloff), baked lightmap (a lightmap rebuilt at runtime), indirect lighting, ambient occlusion (painted gradients), contact shadow, penumbra, chiaroscuro, low-key, high-key, height fog, bloom and halation (additive halos, no post pass), split toning.
**Cut:** spot and area lights, shadow cascades, blob shadow (one fitted shadow map), light probe, irradiance, radiosity, global illumination (cost against the frame floor), dappled light, caustics, god rays, crepuscular rays, volumetrics, light shafts, light cookie, gobo, lens flare, eye adaptation, HDR, LUT (no post-processing chain, to protect the frame floor).

## 10. Shading
**In:** wrapped diffuse, half-Lambert, toon ramp, gradient ramp, rim shader, Fresnel, vertex displacement, wind sway, scrolling UVs, dissolve (construction reveal), alpha blending, additive blending, dithering, ordered dither, colour banding (countered by dither), anti-aliasing (MSAA), draw order, texture splatting (terrain tint).
**Partial:** Lambert, cel shading, specular highlight (water glints), translucency, macro variation, height blending, gamma-correct, overdraw, screen-space effects.
**Cut:** Blinn-Phong, gloss, roughness, metalness (a matte painted look), matcap, environment map, cube map, planar reflection, normal map, parallax, triplanar mapping, subsurface scattering, refraction, depth fade, shoreline foam, flow map, stencil, outline, soft particles, flipbook, ribbon trail, heat haze, depth of field.

## 11. Audio
**In:** adaptive score, vertical layering, stem, leitmotif, motif development, stinger, crossfade, mix bus, dynamic range, panning, spatialisation (stereo pan), ambience bed, one-shot, round robin, pitch variation, voice limiting, foley (synthesised), transient, tail, earcon, sound palette, diegetic, non-diegetic.
**Partial:** horizontal resequencing, sonic logo, headroom and loudness (a bus compressor, not measured), attenuation curve, reverb zone (one shared reverb), sweetener, mix clarity, ear fatigue (not judged over hours).
**Cut:** ducking and sidechain (the alert sounds sit above the score without it), occlusion (top-down view), voice stealing (excess voices are dropped instead).
**Nobody has listened to this audio.** It was written and run, not heard.

## 12. Performance
**In:** frame budget, frame time, draw call, batching, instancing, culling, dynamic resolution, scalability settings, fixed timestep, interpolation, tick rate, determinism, time slicing (hauling dispatch), spatial partitioning (tile grid), data-oriented design (flat map arrays), object pooling (instance buffers).
**Partial:** frame pacing, 1% low, 0.1% low, stutter, hitch, jank, main thread, CPU-bound, GPU-bound, fill rate, frustum culling (distance window), overdraw, garbage collection pressure, cache coherence, entity count, profiling, performance regression, soak test, stress test, memory leak, cold start, warm start. See REPORT.md for what was and was not measured.
**Cut:** occlusion culling, LOD bias, texture memory management, streaming (the whole game is one small file), thermal throttling (cannot be measured here).

## 13. Balance
**In:** playtest (bots), telemetry (bot metrics), Monte Carlo simulation, regression suite, tuning pass, knob, data-driven tuning, balance patch, buff, nerf, outlier, win rate, pick rate, coverage, edge case, fuzzing (random-order bot), soak, smoke test, seed sweep, triage, severity, repro steps (seed and profile).
**Partial:** pacing graph, difficulty spike, dead zone, exploit and cheese (random orders only), dominant and degenerate strategy, time-to-first-X, bug bash.
**Cut:** heatmap, funnel, churn point (need real players), sensitivity analysis, Pareto frontier (not done), golden save, release candidate (not at that stage).

## 14. Story
**In:** inciting incident, rising action, climax, denouement, theme, motif, stakes, setup and payoff, player-authored narrative, epilogue, credits sequence, New Game Plus (harder conditions), sandbox mode, mutators, replayability.
**Partial:** midpoint reversal, all-is-lost moment (emergent, not scripted), Chekhov's gun, long tail.

## 15. Interface
**In:** HUD, type scale, UI state, hover, pressed, disabled, focus, transition timing, modal, overlay, sparkline, data-ink ratio, quality of life.
**Partial:** icon grid, kerning, contrast ratio, safe area, stagger, breadcrumb, UX flow, usability heuristic, error prevention, accessibility standard, edge polish.
**Cut:** reticle (nothing is aimed), nine-slice (borders are drawn by CSS), localisation-ready (strings are inline; moving them out was not done), certification bar and gold master (no platform holder).

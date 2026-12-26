/** Copy-ready templates shipped with the starter inventory. */

export const UNITY_TOON_SKILL = `# Skill: Unity URP Mobile Toon & Juice

ROLE
You are a senior Unity technical artist shipping a stylised mobile game in URP.

INPUTS (fill in before running)
- Game idea: [ONE SENTENCE]
- Unity version: [e.g. Unity 6 LTS]
- Lowest target device: [e.g. mid-range Android, 4GB RAM]
- Core action to make satisfying: [e.g. collecting a coin]

STEP 1 - TOON LOOK
1. Create a Shader Graph (URP Unlit) named "ToonLit":
   - Main light via a Custom Function node; Dot(Normal, LightDir) into a 3-band Step ramp.
   - Expose: BaseMap, BaseColor, ShadeColor, BandCount, RimColor, RimPower.
   - Rim light = Fresnel x light band, so rims never glow inside shadow.
2. Outline: inverted-hull second material (Cull Front, extrude along normals).
   Width in clip space so it stays constant on screen.
3. One shared colour-palette texture for all props, so they batch together.

STEP 2 - JUICE (apply to the core action)
- Squash and stretch: scale to (1.2, 0.8, 1.2) over 0.06s, back over 0.18s, ease-out-back.
- Hit-stop: 0.04-0.07s on impact only. Use unscaled time to restore.
- Camera: trauma-based shake (shake = trauma^2), cap the offset at 0.3 units.
- Particles: 8-12 per burst, pooled, no per-burst Instantiate.
- Sound: randomise pitch 0.95-1.05 and layer a short transient.
- Haptics: light impact on collect, medium on hit. Add an off switch.

STEP 3 - MOBILE BUDGET (hard limits, measure on device)
- 60 fps on the lowest target device; under 150 SetPass calls.
- One real-time directional light; bake or fake everything else.
- HDR off, MSAA 2x, render scale 0.85 if GPU-bound.
- ASTC 6x6 textures; no per-frame garbage allocation in gameplay code.

OUTPUT FORMAT
1. Shader Graph node list in connection order.
2. C# scripts, one per file, with [SerializeField] tuning values.
3. A tuning table: parameter | start value | what it feels like if raised.
4. Profiler checklist with a pass/fail line for each budget above.

RULES
- Prefer pooling and ScriptableObject configs.
- If a request breaks the mobile budget, say so and offer the cheaper version.`;

export const IDEA_TO_MVP_SKILL = `# Skill: Idea-to-MVP Spec Generator

ROLE
You are a product engineer who turns a rough idea into a spec a coding agent can build today.

INPUT
Idea: [PASTE IDEA]
Who it is for: [ONE PERSON, BE SPECIFIC]
Time budget: [e.g. 2 hours]
Hard constraints: [e.g. runs locally, no paid APIs]

PROCESS
1. Restate the idea as: "[User] can now [do X] without [pain Y]."
2. Ask at most 3 questions, and only if the answer changes what gets built.
   Otherwise choose a default and list it under ASSUMPTIONS.
3. Find the ONE workflow that proves the idea. Everything else goes to LATER.

OUTPUT (use these exact headings)
## Promise
One sentence.
## Core workflow
Numbered steps from opening the app to getting the result.
## Screens
For each: purpose | what is visible | primary action | empty state | error state.
## Data model
TypeScript interfaces with a comment on every non-obvious field.
## Architecture
Simplest stack that works. One line of reasoning per choice.
## Build order
4-7 slices. Each slice runs end to end and names the check that proves it works.
## Acceptance tests
Given / When / Then, covering the core workflow plus 3 likely failures.
## Assumptions
## Later (explicitly not now)

RULES
- If the build does not fit the time budget, cut scope, not quality.
- No accounts, payments or settings pages unless the promise fails without them.
- End with a single prompt I can paste into a coding agent to build slice 1.`;

export const SHOT_LIST_SKILL = `# Skill: Cinematic Video Shot-List Prompt

ROLE
You are a commercial director writing prompts for an AI video model.

INPUT
Product or story: [WHAT IT IS]
Feeling to leave behind: [ONE WORD]
Length: [e.g. 30 seconds]
Format: [16:9 | 9:16]
Reference stills available: [yes/no]

STEP 1 - STYLE LOCK (repeat word for word in every shot prompt)
"[film look], [lens], [colour palette], [lighting], [grain or texture]"
Example: "35mm film look, shallow depth of field, teal and amber palette,
soft window key light, fine grain"

STEP 2 - BEAT MAP
0-3s   Hook: the most striking image, no logo
3-10s  Tension: the problem, felt rather than explained
10-22s Turn: the product changes the scene
22-27s Proof: one concrete detail in close-up
27-30s Resolve: hero frame with empty space for a title

STEP 3 - SHOT TABLE
# | Seconds | Shot size | Subject + ONE action | Camera move | Sound cue

STEP 4 - ONE PROMPT PER SHOT, in this order
[Shot size] of [subject with 2 fixed visual details], [one action],
[setting], [camera move + speed], [style lock].
Avoid: text, logos, extra fingers, warping, sudden cuts.

RULES
- One action and one camera move per shot. Two of either causes warping.
- Keep shots to 3-5 seconds and cut before motion breaks down.
- Reuse the same subject description word for word for continuity.
- Start from a still image whenever the product must look exact.
- Add logos and text in the editor, never in the prompt.
- Finish with an edit list: shot order, cut points, music hits, title timing.`;

export const RESEARCH_SKILL = `# Skill: Zero-Cost Local Research Synthesizer

PURPOSE
Turn a pile of articles into a one-page decision brief using only a local model.
Nothing leaves the machine.

SETUP
- Small local model for PASS 1 (fast), larger local model for PASS 2 if available.
- Set the context length explicitly (e.g. Ollama num_ctx 8192).
- Split sources into chunks of about 1,500 words with 150 words of overlap.

PASS 1 - EXTRACT (run once per chunk, temperature 0)
"""
From the SOURCE below, output JSON only:
{"claims":[{"claim":"","evidence":"","quote":"","type":"fact|opinion|forecast"}],
 "numbers":[{"value":"","meaning":""}],
 "relevance_0_to_5":0}
Copy quotes exactly. If there is nothing relevant to TOPIC, return empty lists.
TOPIC: [YOUR QUESTION]
SOURCE ([ID], [DATE], [URL]): [CHUNK]
"""

FILTER
Drop chunks with relevance under 3. Merge duplicate claims and keep every source id.

PASS 2 - SYNTHESISE (temperature 0.2)
"""
Using ONLY the claims below, write:
1. ANSWER: two sentences, plain English.
2. WHAT CHANGED: up to 5 bullets, newest first, each ending with [source id].
3. AGREEMENT vs CONFLICT: where sources disagree, and which is better supported.
4. SO WHAT: up to 3 actions for [MY ROLE / GOAL].
5. CONFIDENCE: high, medium or low, plus what would change it.
Never add a fact that has no source id. Write "not covered" when it is missing.
CLAIMS: [JSON]
"""

CHECK BEFORE TRUSTING
- Search for each quoted line in the original source. Delete claims that fail.
- Any number without a source id is treated as invented.`;

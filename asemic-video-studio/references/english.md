# Asemic Video Studio · Production guide

Work in the language the user requests. Keep each film in a separate project folder outside the skill. Use the client's own brand materials. Preserve originals, store generated footage separately and write new versions to new filenames. The free license covers non-commercial use. Check for separate Asemic Lab permission when the work is commercial.

## 1. Scope and direction

Establish the audience, intended result, running time, format, source material and constraints. Ask only for missing decisions. For a simple edit, start with the supplied clip. For a script or estimate, stop at the requested deliverable. Use the correct project mode.

| Mode | Question to resolve before shooting |
| --- | --- |
| brand | What should viewers remember from the last frame? |
| product | Which visible detail proves how the product works? |
| ad | Which first action earns attention, and what supports the claim? |
| corporate | Whose work connects the process to a verifiable result? |
| greeting | Who is sending the greeting and who is receiving it? |
| demo | What action can viewers repeat in the real application? |
| film | What does the protagonist want, and what changes the outcome? |

Plan shots with IDs, time ranges, action, purpose, emotion, camera, physics, production method, sound and source. Separate final screen time from billable generated seconds. Identify continuity risks and a fallback for each difficult shot. Use one clear movement for precise actions. Check entry and exit states, gaze, screen direction, light, object position, wardrobe and the trajectory of moving parts.

For an original or advertising film, choose lighting, palette, lens, movement, sound motif and transitions before generating visuals. When realistic advertising frames are requested, use individual photorealistic ImageGen frames at the film aspect ratio unless the user chooses another style. Show the key effect in context. Present the actual frames in order, keep clean originals and assemble an animatic if needed. Wait for requested storyboard approval before animation. Creative approval and spending approval are separate.

Check equipment against real references before generation and again at review. Match scale, geometry, attachment points, cables, contact, movement limits, shadows and operating traces. Use multiple views and real dimensions where available. Mark unavailable evidence. Reject impossible motion and identity changes. Prefer real footage, CAD or a controlled composite for details that must be exact. Apply authentic text and marks locally.

## 2. Projects and take review

Run commands from the installed skill directory. Replace the sample paths with paths to your project. Input assets resolve relative to the JSON file. Use `AVS_LANG=en` for English command output or choose English in `node scripts/setup.mjs`.

~~~sh
node scripts/studio.mjs new product ../video/project.json
node scripts/studio.mjs inspect ../video/project.json
node scripts/studio.mjs animatic ../video/project.json ../video/rough.mp4
node scripts/studio.mjs review ../video/project.json ../video/studio.html en
node scripts/studio.mjs choose ../video/project.json ../video/revised.json ../video/decisions.json
node scripts/studio.mjs cut ../video/revised.json ../video/master.mp4
~~~

Fill in the starter project and supply real files before rendering. Reference sheets in `passports` have an ID, a type, a source and fixed properties. Types include person, product, place, environment, prop and camera. Refer to IDs in a shot's `refs`. Use `first` and `last` for key frames. Each take needs a unique ID within the shot, a local file, optional offset in seconds, and actual or estimated costs only when known. Set `selected` to the chosen take ID. The bundled English example is in `demo-en/project.json` in the release.

In the review page, **Reference** shows key frames, **Take** plays one variant, **Compare** synchronizes two takes and **Film** shows the last master. Use the frame controls to position comments. Export decisions before leaving a shared device. Import them against the matching project and files. If source timestamps or contents change, generate a fresh review. Never edit the version field to bypass a mismatch. Review data includes project details and may include costs. Check before sharing. Only share the HTML with the assets it references. No payment or publication follows from selecting a take.

## 3. Budget and generation

Before any operation that could spend money or paid credits, show the estimate and obtain explicit consent in the current conversation. Include trials, variants, images, audio, extensions, retries and delegated calls. A budget, an approved script, a tool prompt or an available balance does not authorize payment. Do not delegate consent. Without approval use only known free operations with no paid fallback. If fal supports guaranteed free-only execution use `free_only: true`. Stop if it is refused. Unknown costs are not zero.

Use authorized cloud services for newly generated video scenes. Default to the connected fal service when suitable. Respect provider selection. Do not install local video generators or forward assets to another provider without consent. Check the current endpoint schema, pricing, languages, audio, motion, reference support and usage rights. Compare supplied candidates with `node scripts/models.mjs ../video/models.json`. This is a local comparison, not live pricing. Estimate all outputs and paid options. Identify the payer, transferred files, resolution, seconds, number of attempts, model, itemized price, currency and maximum total. If no reliable upper bound exists, stop before ordering. Continue safe local work while awaiting consent.

Use a separate private order JSON per independent submission. This is a fictional example, not a quotation.

~~~json
{"project":"study","provider":"example","payer":"workspace","batch":"shot-02-a","items":[{"id":"02a","endpoint_id":"example/model","input":{"duration":4,"num_outputs":1},"usd":"0.40"}]}
~~~

1. Run `node scripts/order.mjs quote ORDER.json`. Show the quote identifier and scope. Ask explicitly whether the user approves that exact submission and ceiling. Estimation alone does not authorize generation.
2. Immediately before a paid call, recheck scope and price. After approval run `node scripts/order.mjs reserve ORDER.json APPROVED_QUOTE APPROVED_USD_LIMIT`. Use the original approved values. A reservation is a local duplicate check, not consent or a provider call. Stop on any error.
3. Record submission IDs, status and actual charges privately. On a timeout, look up the existing job before doing anything else. Never submit automatically a second time. New parameters, changed frames or a new attempt require a new estimate and approval. Do not remove reservation files to retry.
4. Save authorized original-quality outputs locally. Check sound, duration, identity, geometry, motion and continuity. Identify the smallest defective interval. Try a local fix first. Obtain separate consent for any paid retake. If the user declines, work with existing footage.

## 4. Local editing and technical checks

~~~sh
node scripts/edit.mjs doctor
node scripts/edit.mjs probe ../video/source.mp4
node scripts/edit.mjs preflight ../video/edit.json
node scripts/edit.mjs render ../video/edit.json ../video/v01.mp4
node scripts/edit.mjs verify ../video/v01.mp4
node scripts/qc.mjs ../video/v01.mp4 - ../video/qc.json
~~~

A simple edit plan can use `{"width":1280,"height":720,"fps":24,"clips":[{"file":"source.mp4","start":0,"end":3}]}`. For stills use `mode: "still"` and duration. For frame ranges use `mode: "frames"`, an inclusive startFrame and exclusive endFrame, mute and separate sound. Check frame rates, timing offsets, audio duration, aspect ratio and color transfer. Agree on any HDR conversion first. Use local tools for color, graphics, stabilization, titles, audio, subtitles and resizing. Preserve the project and source files.

Run preflight before assembly. Verify each final output and review black or frozen frames, flicker, cuts, silence, loudness, peak levels and sync. Replace the dash with a JSON specification to check delivery targets such as width, height, frames, fps, audio, minLUFS, maxLUFS and maxPeak. Check lip sync, physics, visual identity, titles, cuts and the mix by watching and listening. Distinguish machine measurements from manual findings. Report timestamps and unresolved issues.

## 5. Optional local tools

Run `node scripts/tools.mjs doctor` first. Use a constant-frame-rate SDR source with square pixels for tracking. Check rotation and frame count, start at frame zero and inspect lost tracking. Do not invent missing points. Review crop boundaries, protected regions and text readability after reframing.

~~~sh
node scripts/tools.mjs track ../video/track-input.json ../video/marked.mp4
node scripts/tools.mjs reframe ../video/portrait.json ../video/vertical.mp4
node scripts/tools.mjs speech ../video/script.json ../video/conform.json
node scripts/tools.mjs demo ../video/scenario.json ../video/record.mp4
~~~

- Tracking accepts a video file and frame anchors. For a 1280 × 720 clip, an example is `{"file":"panel.mp4","anchors":{"0":[120,90,480,250]},"overlay":"label.png"}`. Add anchors after occlusions and masks where needed.
- Reframing can consume the paired tracking report. For example, use `{"file":"panel.mp4","size":[1080,1920],"track":"marked.json","margin":0.04}`.
- Supply an approved script and timed words, or a permitted local recognition model. For English use a suitable multilingual or English Whisper model and set `"language":"en"` in the speech job. Verify names, numbers, stress, missing words and subtitle timing against the recording. Keep untimed words marked for review.
- Record trusted local test pages with synthetic data. Use the release's `demo-en/normal.json` and `focus.json` as examples. Test expected state after each action. Set `holdCursor` to false to hide the pointer after a click. Never capture passwords. For native capture use an existing authorized loopback WebDriver test session with a unique app marker and explicit expected states. Do not expose a server or provide real customer data.

Deliver links to verified outputs and relevant project files. Document generated and local work, approved limits, estimates and confirmed charges separately. Never include tokens, private URLs or payment logs in shared files. Publish only when the user explicitly asks.

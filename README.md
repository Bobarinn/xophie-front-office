# Xophie front office

Step 6 lets a visitor ring the bell. The camera leans down to the counter and the lamp follows Xophie’s voice. There is no recorded voice, caption or appointment card yet, and the site and application remain separate.

[Motion reference for the public site](MOTION.md) · [Room study](renders/step-01/README.md) · [Sunlight study](renders/step-02/README.md) · [Materials](renders/step-03/README.md) · [Phone, plant and chairs](renders/step-04/README.md) · [Light, air and lens](renders/step-05/README.md) · [The bell, the camera and the lamp](renders/step-06/README.md) · [Call review](renders/step-06/compare.html)

## Preview

With Node 24, run `npm ci` and `npm run dev`. Open [the visitor view](http://127.0.0.1:5193/). The room is drawn on load, on resize, as the sun moves and while the camera, bell or lamp changes. Between those, only dust and grain are redrawn, at about 30 frames a second. With reduced motion they hold still. It uses WebGPU with a WebGL 2 fallback. Append `?webgl=1` to check the fallback.

Press **Shift+T** to reveal the time scrubber, use the arrow keys to step by one minute, and press **Escape** to hide it. During a call **Escape** hangs up instead. The six buttons jump to review times. **Local now** resumes the clock. The live page re-reads the local clock and pauses rendering when the document is hidden.

- [Fixed local time](http://127.0.0.1:5193/?time=19:42) accepts any valid 24-hour HH:MM value. A missing or invalid value leaves the clock running.
- [Art-directed golden hour](http://127.0.0.1:5193/?time=17:30&date=2026-03-20&lat=32&lon=-78.5&tz=-5) and [the corresponding geometric direction](http://127.0.0.1:5193/?time=17:30&date=2026-03-20&lat=32&lon=-78.5&tz=-5&solar=exact) share a sky. The hero brings the direct beam toward the south window to keep shadows in the small office. “Exact solar angles” uses the unmodified computed vector. The angle readout always shows the astronomical position.
- Use `?debug=1` to open the controls on a touch device. Combine URL parameters with `&`. The calendar override is `date=YYYY-MM-DD`. Latitude and longitude are signed degrees north and east. The `tz` parameter is the signed UTC offset in hours.
- Without overrides the scene uses 32° N, a longitude estimated from the standard time zone and the browser’s local UTC offset. These are approximate lighting coordinates. The site makes no location request.

## Lighting model

The clock uses the fractional year, equation of time and solar declination from [NOAA’s solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF). The geometric elevation drives the atmospheric sky and the transitions between sunlight, twilight, streetlight and lamp light. Three banks of 33 slats cast shadows, with some rays intercepted by procedural exterior branches.

The shadow filter adapts the blocker search and filtering idea from [Fernando’s percentage-closer soft shadows](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf). It first follows the ray back to the window and stops if a wall is in the way. Then it tests four depths relative to the window plane, corrects for surface slope and takes 12 samples across the resulting disk. Lamp shadow caching assumes the furniture stays still. Only the bell plunger moves.

Reflected light is solved on the CPU in `src/bounce.ts`. The room is cut into about 850 patches whose view of each other is measured once, in roughly 150 ms at startup. When the sun has moved a quarter of a degree, six reflections are solved again in about 25 ms and stored in a coarse volume that every surface reads (`src/irradiance.ts`). The desk lamp is solved once and scaled, so its level can change on every frame. The patches use simple boxes for the desk and leave out the chairs, plant and phone.

## Lens

`src/lens.ts` turns the rendered room into a photograph. It marches view rays through the sun's shadow map for the beams, then adds glow, blur behind the focal distance, vignette, white balance, AgX tone mapping and grain. Focus sits on the bell and the front of the lamp. Exposure, white balance and haze for each hour are set in `src/study.ts`.

## Interaction

`src/visit.ts` holds everything a visitor can do. It draws nothing and reports what changed, so `src/main.ts` redraws only when needed. The brass bell, the button and the keyboard all run the same action.

- `src/call.ts` moves one call through `idle`, `ringing`, `live` and `ended`. Its timed cues are dropped when the call ends.
- `src/motion.ts` has the followers for the camera, plunger and lamp. They give the same path at any frame rate and can change direction from their current position and speed.
- `setVoiceLevel(0..1)` drives the lamp. The globe rises in 60 ms and falls in 220 ms. The room light is slower. `src/rehearsal.ts` stands in for real speech with a silent sample until voices are added.
- `src/chime.ts` synthesizes the bell and its room echo. Sound is prepared on the first pointer movement or keyboard focus.
- `src/camera.ts` holds the standing and counter positions. `src/pace.ts` lowers the drawing resolution if a machine cannot keep up while the room is moving.

## Finishes

The texture workers synthesize seeded, repeatable maps for oak, quartzite, lime plaster, polished concrete and brass. Each finish uses sRGB colour with a linear normal map carrying roughness in the fourth channel. The oak is mapped per board before bending. An oblique projection carries the veins over the edge of the stone. The brass uses the local room reflection and a finite reflection of the lit globe. The opal combines a reflective outer surface with simulated scattering through the shell.

A half-float cube camera captures the room from inside the globe as the sun moves. Mirrored cameras provide reflections for the floor, worktop and glazing. Secondary views use diffuse copies to avoid recursive reflections. The lamp and bell contact shading assumes the current positions and footprints. Texture synthesis runs on load and can take a few seconds on a cold start.

## Furnishings

`src/furnishings/` builds the phone, plant and chairs from code, with positions in `layout.ts`. The upholstery is a generated plain weave with pale and dark fibres. The phone resin reflects the same room probe as the brass and receives an approximate bounce of lamplight from the stone. Its contact shading, like that of the chairs, follows the positions in the layout.

## Review

After each numbered step, render and inspect **all six** local times in order. Keep the same camera, aspect ratio, date and latitude across the set. Record the date and latitude once solar positioning is in use. Identify what still looks computer-generated, fix the most distracting issues within that step, then capture and check the revised set. Show all six frames with the remaining critique and stop until the next step is requested.

The motion reference covers the captions, card and controls still to come. The step comparisons use March 20, 2026 at 32° N, 78.5° W and UTC−5. The live view uses the current day.

Start the development server with `XOPHIE_REVIEW=1 npm run dev` and open [the frame controls](http://127.0.0.1:5193/?review=1). “Render review frames” replaces the twelve 1920 × 1200 JPEGs in `renders/step-06/`, six standing and six at the counter, with frames downsampled from 3840 × 2400. [Switch between them](http://127.0.0.1:5193/renders/step-06/compare.html) or watch the clip on the review page. The export route is local to the development server and disabled by default.

To time a frame, run `measure('17:30', 2560, 1440)` in the browser console on the frame controls page. It returns milliseconds for a full redraw. Add `60, 'all', speaking` for the counter view.

Run `npm test` for solar, clock, bounced light, procedural texture and interaction checks and `npm run build` to type-check and build.

## Layout

- The 5 × 4 m room has a 2.8 m shell with a suspended ceiling. +X faces south and Y measures height from the floor.
- The passage is 1.08 m clear with a 2.37 m crown. Its staff corridor continues outside the room envelope.
- The reception counter has a 1.03 m top, a curved 2.25 m run, a recessed base and a lower staff work surface. The work surface ends just over a metre from the rear wall.
- The camera is level at 1.56 m and at 1.22 m during a call. A vertical lens shift reveals the countertop. Portrait crops favor the lamp and bell over the passage.

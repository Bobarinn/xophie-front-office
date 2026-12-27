# Xophie front office

![A small dental reception at 5:30 PM. Low sun throws the shadows of blinds and a plant across the wall, behind the words “The front desk never closes.”](renders/step-10/1730.jpg)

Xophie is an AI receptionist for dental offices, and this is its front desk. The room is drawn live in the browser and lit by the visitor's own time of day. Ring the bell and Xophie answers out loud: it asks what is wrong, finds an opening, fills in an appointment card and writes down everything it did.

A portfolio project by Kolade Victor Abobarin. Brightside Dental is not a real practice.

<table>
  <tr><th width="33%">Morning</th><th width="33%">Dusk</th><th width="33%">During a call</th></tr>
  <tr>
    <td><img src="renders/step-10/0900.jpg" alt="The same room in clean morning light"></td>
    <td><img src="renders/step-10/1930.jpg" alt="The same room at dusk, lit by the desk lamp"></td>
    <td><img src="renders/step-10/live-1730.jpg" alt="The view from the counter, with captions, an appointment card and a call log"></td>
  </tr>
</table>

- **The room is made in code.** There are no 3D model files or photographs. TypeScript builds every object and texture, and three.js draws them with WebGPU, or WebGL 2 where that is missing.
- **The light is worked out, not painted.** The height of the sun and the colour of the sky come from the date, time and place. The beam is turned toward the window so that shadows fall inside, and the reflected light is solved from there.
- **The conversation is real.** LiveKit carries the call to a Python voice agent that uses Deepgram to listen, GPT-4.1 mini to think and Cartesia to speak. Its code is in [xophie-agent-livekit](https://github.com/Bobarinn/xophie-agent-livekit/blob/front-office/front_office.py). Each call is saved as text in Neon Postgres.
- **It loads quickly and adapts.** The words and a still picture appear in about 0.1 seconds on an Apple M2, and the room follows after about 1.6. It picks one of three quality levels to suit the machine.
- **It works without a mouse or a graphics chip.** The bell and call can be used by keyboard and screen reader, and with reduced motion the camera stays still.

The [Step 10 report](renders/step-10/README.md) has all six hours of the day and an honest list of what still looks computer-generated. The [Step 9 report](renders/step-09/README.md) has the measurements.

## Privacy

Xophie is a portfolio project, not a real dental practice. When you ring the bell, LiveKit, Deepgram, OpenAI and Cartesia process your voice and words so Xophie can answer. The text of the call is saved in a private database (Neon), and phone numbers and email addresses are removed automatically. Please don't share real medical details.

## Run it

It needs [Node 24](https://nodejs.org).

```bash
git clone https://github.com/Bobarinn/xophie-front-office.git
cd xophie-front-office
npm ci
npm run dev
```

Then open `http://127.0.0.1:5193`. Without any keys the bell plays a silent sample call. [Live calls](#live-calls) explains how to connect the voice agent.

## How it was made

Each step ended with pictures at the same six hours and a critique.

1. [The room and the camera](renders/step-01/README.md)
2. [Sunlight and shadows](renders/step-02/README.md)
3. [Materials](renders/step-03/README.md)
4. [The phone, plant and chairs](renders/step-04/README.md)
5. [Reflected light, air and lens](renders/step-05/README.md)
6. [The bell, the camera and the lamp](renders/step-06/README.md)
7. [The words, the card and the log](renders/step-07/README.md)
8. Recorded voices were planned here and dropped, because the bell now reaches a live agent.
9. [Phones, access and speed](renders/step-09/README.md)
10. [Final polish and the website](renders/step-10/README.md)

[The motion notes](MOTION.md) describe how things on the page should move.

## Preview

The room is drawn on load, on resize, as the sun moves and while the camera, bell or lamp changes. Between those, only dust and grain are redrawn, at about 30 frames a second. With reduced motion they hold still. It uses WebGPU with a WebGL 2 fallback. Append `?webgl=1` to check the fallback.

Press **Shift+T** to reveal the time scrubber, use the arrow keys to step by one minute, and press **Escape** to hide it. During a call **Escape** hangs up instead. The six buttons jump to review times. **Local now** resumes the clock. The live page re-reads the local clock and stops drawing when it is hidden or scrolled out of view.

- **Fixed local time:** `?time=19:42` accepts any valid 24-hour HH:MM value. A missing or invalid value leaves the clock running.
- **Golden hour:** `?time=17:30&date=2026-03-20&lat=32&lon=-78.5&tz=-5` shows the art-directed light. Add `&solar=exact` for the true direction of the sun under the same sky. The hero brings the direct beam toward the south window to keep shadows in the small office. “Exact solar angles” uses the unmodified computed vector. The angle readout always shows the astronomical position.
- Use `?debug=1` to open the controls on a touch device. Combine URL parameters with `&`. The calendar override is `date=YYYY-MM-DD`. Latitude and longitude are signed degrees north and east. The `tz` parameter is the signed UTC offset in hours.
- Without overrides the scene uses 32° N, a longitude estimated from the standard time zone and the browser’s local UTC offset. These are approximate lighting coordinates. The site makes no location request.

## Placing it in a page

```ts
import { mountFrontOffice } from './src/front-office';

const office = mountFrontOffice(document.querySelector('#office')!, {
  practice: 'Brightside Dental',
  hours: { mon: ['08:00', '17:00'], fri: ['08:00', '14:00'] },
  onRing(office, signal) {
    // Start a call here. `signal` aborts when it ends for any reason.
    office.setPhase('live');
    office.pushCaption('Xophie', 'Thanks for calling. How can I help?');
  },
});
```

The element needs a height. All options are optional, and without `onRing` the bell plays `src/sample-call.ts`. The handle has:

- `setPhase('idle' | 'ringing' | 'live' | 'ended')`. A visitor’s press moves to `ringing` and calls `onRing`. Setting the phase from code never does.
- `setVoiceLevel(0..1)` for the lamp, while Xophie speaks.
- `pushCaption(who, text)`. Pass the whole turn again as it grows and it is rewritten in place.
- `pushLogEntry(text)`, stamped with the time shown on the page.
- `setAppointment({ patient, reason, when, provider, status })`. Only the fields given are changed. An empty string clears one.
- `destroy()` ends the call and removes everything.

## On the website

The website is a Next.js app in its own repository. With both folders side by side, `npm run site` builds the office and puts it there:

- `public/office/` holds the page, its fonts, still pictures and 3D code. The website loads `office.js` in the browser and calls `openOffice(element, privacyAddress)` from `src/visitor.ts`, which returns a function that closes the office again.
- `lib/office-ring.ts` is a copy of `server/ring.ts`, served at `/api/ring`.

Run it after any change here, then commit the result there. Set `XOPHIE_SITE` if the website is somewhere else.

## Live calls

`src/live-call.ts` runs a real call. It asks for the microphone, gets a pass from `/api/ring` and joins a new LiveKit room, where `front_office.py` in the xophie-agent repository answers as a demo office. The agent's words, its log entries and the appointment card arrive as they happen, and its voice drives the lamp. The LiveKit library is loaded when the bell is rung.

If there is no microphone, no answer or no free time left, the visitor gets the sample call and the log says why. `?sample=1` always plays the sample call.

`server/ring.ts` hands out the pass. Vite serves it in development and `api/ring.ts` serves it on Vercel. Visitors choose nothing: the room is new each time, the pass lasts two minutes and allows a microphone only, and requests from other sites are refused. To stay within LiveKit's free credit there is a limit of 45 minutes a month, 15 minutes a day and three calls at once. A call lasts three minutes at most. The same limits are in `front_office.py`, which has the last word.

The agent saves each call as text in a Neon table. The page never touches that table. The server function can read the minutes used and nothing else.

To run it locally, copy `.env.example` to `.env.local` and fill it in, then in `xophie-agent` run:

```bash
AGENT_NAME=xophie-local .venv/bin/python agent.py dev
```

Always give a local agent its own name. With the default name it would share real calls with the deployed one.

## Words

`src/overlay/` holds the page over the picture. The room itself never contains text.

- `placement.ts` projects points of the room to find the bare wall, and picks one of three layouts: `wide`, `low` for a phone held sideways, and `stacked` with a paper sheet at the bottom.
- `lettering.ts` chooses dark or pale lettering from the wall behind the smallest words, and how much halo they need.
- `overlay.ts` builds the page and its screen reader announcements. `words.ts` formats clocks and trims long captions to their last sentences.
- `src/hours.ts` decides whether the office is open. Hours may run past midnight, and a missing day is closed.
- `src/front-office.ts` joins the page, the room and one call. If the room cannot be drawn the call still works.
- The fonts are Schibsted Grotesk, Newsreader italic and IBM Plex Mono, served from this project. [Licences](src/overlay/fonts/LICENSES.txt).

## Loading and quality

The words and a still picture of the room are on the page at once. `src/front-office.ts` then fetches `src/room.ts`, which builds the room in slices of about 12 ms (`src/slices.ts`) so that the page keeps responding.

- `src/quality.ts` holds three levels: `full`, `balanced` and `light`. They share the light, materials and composition and differ mostly in the size of the picture. `src/appraise.ts` times the graphics chip while the textures are made and takes the finest level that can hold 60 frames a second. Phones use `light`. Append `?quality=full`, `balanced` or `light` to choose one.
- `src/graphics.ts` decides whether there is a chip that can draw the room. If not, or if it is lost later, the still picture stays and the call works as usual.
- `src/poster.ts` shows the still picture whose sun is closest to the visitor's, cropped so that the bell is where the room will draw it. The pictures in `src/posters/` are photographs of the room. After changing the room or its light, make them again with `node scripts/posters.mjs` while the development server is running.

## Access

The page order is GitHub, the bell, then the call log. Enter or Space rings, Escape hangs up, and focus stays on the button. Ringing, answering and the ending are announced, and the call log can be read at any time. Captions are announced only in the sample call, because in a real one Xophie is already speaking. With reduced motion the camera, dust and grain hold still while the light follows the clock. `prefers-contrast: more` puts the words on plain cards.

## Lighting model

The clock uses the fractional year, equation of time and solar declination from [NOAA’s solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF). The geometric elevation drives the atmospheric sky and the transitions between sunlight, twilight, streetlight and lamp light. Three banks of 33 slats cast shadows, with some rays intercepted by procedural exterior branches.

The shadow filter adapts the blocker search and filtering idea from [Fernando’s percentage-closer soft shadows](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf). It first follows the ray back to the window and stops if a wall is in the way. Then it tests four depths relative to the window plane, corrects for surface slope and takes 7 to 12 samples across the resulting disk, depending on the quality level. Lamp shadow caching assumes the furniture stays still. Only the bell plunger moves.

Reflected light is solved on the CPU in `src/bounce.ts`. The room is cut into about 850 patches whose view of each other is measured once, in roughly 150 ms at startup. When the sun has moved a quarter of a degree, six reflections are solved again in about 25 ms and stored in a coarse volume that every surface reads (`src/irradiance.ts`). The desk lamp is solved once and scaled, so its level can change on every frame. The patches use simple boxes for the desk and leave out the chairs, plant and phone.

## Lens

`src/lens.ts` turns the rendered room into a photograph. It marches view rays through the sun's shadow map for the beams, then adds glow, blur behind the focal distance, vignette, white balance, AgX tone mapping and grain. Focus sits on the bell and the front of the lamp. Exposure, white balance and haze for each hour are set in `src/study.ts`.

## Interaction

`src/visit.ts` holds everything a visitor can do. It draws nothing and reports what changed, so `src/room.ts` redraws only when needed. The brass bell, the button and the keyboard all run the same action.

- `src/call.ts` moves one call through `idle`, `ringing`, `live` and `ended`. Anything timed is dropped when the call ends.
- `src/motion.ts` has the followers for the camera, plunger and lamp. They give the same path at any frame rate and can change direction from their current position and speed.
- `setVoiceLevel(0..1)` drives the lamp. The globe rises in 60 ms and falls in 220 ms. The room light is slower. `src/murmur.ts` stands in for real speech until voices are added.
- `src/chime.ts` synthesizes the bell and its room echo. Sound is prepared on the first pointer movement or keyboard focus.
- `src/camera.ts` holds the standing and counter positions. `src/pace.ts` lowers the drawing resolution if a machine cannot keep up while the room is moving.

## Finishes

The texture workers synthesize seeded, repeatable maps for oak, quartzite, lime plaster, polished concrete and brass. Each finish uses sRGB colour with a linear normal map carrying roughness in the fourth channel. The oak is mapped per board before bending. An oblique projection carries the veins over the edge of the stone. The brass uses the local room reflection and a finite reflection of the lit globe. The opal combines a reflective outer surface with simulated scattering through the shell.

A half-float cube camera captures the room from inside the globe as the sun moves. Mirrored cameras provide reflections for the floor, worktop and glazing. Secondary views use diffuse copies to avoid recursive reflections. The lamp and bell contact shading assumes the current positions and footprints. Texture synthesis runs in the background on load.

## Furnishings

`src/furnishings/` builds the phone, plant and chairs from code, with positions in `layout.ts`. The upholstery is a generated plain weave with pale and dark fibres. The phone resin reflects the same room probe as the brass and receives an approximate bounce of lamplight from the stone. Its contact shading, like that of the chairs, follows the positions in the layout.

## Review

After each numbered step, render and inspect **all six** local times in order. Keep the same camera, aspect ratio, date and latitude across the set. Record the date and latitude once solar positioning is in use. Identify what still looks computer-generated, fix the most distracting issues within that step, then capture and check the revised set. Show all six frames with the remaining critique and stop until the next step is requested.

The step comparisons use March 20, 2026 at 32° N, 78.5° W and UTC−5. The live view uses the current day.

With the development server running, `node scripts/frames.mjs renders/step-10` photographs the page at all six hours, before a call and at the booking. Add `390x844` for a phone. It needs Chrome and macOS. To switch between the frames, open `/renders/step-10/compare.html` on the same server.

To see the bare room, start the server with `XOPHIE_REVIEW=1 npm run dev` and open the frame controls at `/?review=1`. “Render review frames” saves twelve 1920 × 1200 frames without words to `renders/room/`, downsampled from 3840 × 2400. The export route is local to the development server and disabled by default.

To time a frame, run `measure('17:30', 2560, 1440)` in the browser console on the frame controls page. It returns milliseconds for a full redraw. Add `60, 'all', speaking` for the counter view.

Run `npm test` for solar, clock, opening hours, lettering, framing, still picture, quality level, bounced light, procedural texture and interaction checks and `npm run build` to type-check and build.

## Layout

- The 5 × 4 m room has a 2.8 m shell with a suspended ceiling. +X faces south and Y measures height from the floor.
- The passage is 1.08 m clear with a 2.37 m crown. Its staff corridor continues outside the room envelope.
- The reception counter has a 1.03 m top, a curved 2.25 m run, a recessed base and a lower staff work surface. The work surface ends just over a metre from the rear wall.
- The camera is level at 1.56 m and at 1.22 m during a call. A vertical lens shift reveals the countertop. Portrait crops favor the lamp and bell over the passage.

# Step 6 · The bell, the camera and the lamp

[Watch the call](call.mp4) · [Switch between standing and at the counter](compare.html) · [Live room](http://127.0.0.1:5193/)

WebGPU · 1920 × 1200 · March 20, 2026 · 32° N, 78.5° W · UTC−5. The standing frames keep the camera, date and framing of the earlier studies.

## Standing

| 06:30 · Dawn | 09:00 · Morning |
| --- | --- |
| [![A cool room with the lamp still lit](0630.jpg)](0630.jpg) | [![Clean white light with blind shadows on the stone](0900.jpg)](0900.jpg) |
| **12:30 · Midday** | **17:30 · Golden hour** |
| [![A bright, neutral room with short slat shadows by the lamp](1230.jpg)](1230.jpg) | [![Amber sun carries the plant and blinds onto the wall](1730.jpg)](1730.jpg) |
| **19:30 · Dusk** | **23:00 · Night** |
| [![A blue room and window around a pool of lamplight](1930.jpg)](1930.jpg) | [![Streetlight through the blinds on a dark wall](2300.jpg)](2300.jpg) |

## At the counter, while Xophie speaks

| 06:30 · Dawn | 09:00 · Morning |
| --- | --- |
| [![The lit globe above the bell in a cool room](live-0630.jpg)](live-0630.jpg) | [![The globe glowing in full daylight beside the bell](live-0900.jpg)](live-0900.jpg) |
| **12:30 · Midday** | **17:30 · Golden hour** |
| [![The globe lit against a pale midday wall](live-1230.jpg)](live-1230.jpg) | [![The globe lit in front of plant and blind shadows](live-1730.jpg)](live-1730.jpg) |
| **19:30 · Dusk** | **23:00 · Night** |
| [![Warm lamplight on the stone against a blue window](live-1930.jpg)](live-1930.jpg) | [![Lamplight on the stone with stars outside](live-2300.jpg)](live-2300.jpg) |

The clip is assembled from rendered frames at 30 a second, using the same timings as the live room. Its pointer movement is scripted, and its bell sound is a close copy without the room echo.

## Changed in this step

- The brass bell can be rung by mouse, touch or keyboard. The plunger dips 5 mm and the bell sounds. The sound is synthesized in the browser.
- The camera leans down from 1.56 m to 1.22 m and is nine tenths of the way there after 0.9 seconds. Hanging up turns it back from wherever it is.
- The view sways by a few centimetres with the pointer, and less at the counter.
- The globe follows Xophie's voice. By day it lights up as she answers. After dark it first settles lower, so there is room to brighten. The rest of the room follows whole phrases, which keeps the walls from flickering.
- One call moves through idle, ringing, live and ended. Each change is announced once to screen readers. **Escape** hangs up.
- Faults that the lower view exposed: a black slot and a dotted bright line along the ceiling, lamplight leaking through the stone, and a blue-green passage at 17:30.

There is no voice yet. A silent rehearsal drives the lamp for 27 seconds and then ends the call. The button is a plain placeholder.

## Speed

Full cost of one frame at 2560 × 1440, median, on an Apple M2 with a 10-core GPU:

| | 06:30 | 09:00 | 12:30 | 17:30 | 19:30 | 23:00 |
| --- | --- | --- | --- | --- | --- | --- |
| Standing, ms | 11.8 | 12.1 | 12.0 | 13.5 | 13.8 | 13.7 |
| At the counter, ms | 11.3 | 11.5 | 11.2 | 12.8 | 13.2 | 12.9 |

60 frames a second allows 16.7 ms. No M1 was available. Scaling by GPU size suggests 15 to 19 ms there, so the evening hours may fall short of 60. If a machine falls behind while the camera moves, the room now lowers its resolution in up to three steps, to 60%, and stays there until the page is reloaded. The WebGL 2 fallback takes 17 to 19 ms at the counter on the M2.

## Critique

- **06:30** — The lamp and bell read well. The large wall is cloudy and empty, and it takes up more of the picture from the counter.
- **09:00** — The voice is visible in daylight, but the lower half of the globe goes close to pure white. A blue patch sits oddly on the phone handset.
- **12:30** — The flattest of the six. The lamp is the only thing with any contrast behind the desk.
- **17:30** — Still the strongest. The shadows give the globe something to glow against. The inner leaves have a blue sheen that looks painted.
- **19:30** — The best frame at the counter. The passage is almost as bright as the lamp and competes with it.
- **23:00** — Calm and believable. The change in the lamp is smallest here, because it is already bright.

Closer to the desk, the oak boards are too regular, the black line beneath the stone is too clean, and nothing on the counter looks used. The door glass in the passage is a flat white strip. At full size the blur on the wall and globe has a fine speckle. A chair is cut off at the right edge of the counter view, and on a phone the desk phone is cut off at the left.

## Checked

Keyboard, touch, double click, ringing the bell during a call and hanging up mid-call were checked in the live page. One activation starts one call. With reduced motion the camera and plunger stay still and the lamp holds a steady glow. WebGL 2 matches WebGPU within one level out of 255 on average at 17:30 and 23:00. The bell was checked by its waveform only. Nobody has listened to it yet.

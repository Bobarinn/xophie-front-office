# Step 9 · Phones, access and speed

[Switch between hours, calls and phones](compare.html) · [Live page](http://127.0.0.1:5193/)

Photographs of the page itself, words included. 1920 × 1200 · March 20, 2026 · 32° N, 78.5° W · UTC−5. The camera, date and framing match the earlier studies. In each call frame the sample call was played from the bell to the booking.

## Arriving

| 06:30 · Dawn | 09:00 · Morning |
| --- | --- |
| [![Dark lettering on a cool wall](0630.jpg)](0630.jpg) | [![Dark lettering on a clean white wall](0900.jpg)](0900.jpg) |
| **12:30 · Midday** | **17:30 · Golden hour** |
| [![Dark lettering in a bright, neutral room](1230.jpg)](1230.jpg) | [![Blind and plant shadows fall across the wall behind the words](1730.jpg)](1730.jpg) |
| **19:30 · Dusk** | **23:00 · Night** |
| [![Pale lettering on a softly darkened wall](1930.jpg)](1930.jpg) | [![Pale lettering in a dark room lit by the lamp](2300.jpg)](2300.jpg) |

## On a phone

| 09:00 | 17:30 | 19:30 | 19:30, booked |
| --- | --- | --- | --- |
| [![The title on a bright wall above a paper sheet](phone-0900.jpg)](phone-0900.jpg) | [![The title over blind shadows](phone-1730.jpg)](phone-1730.jpg) | [![Pale lettering at dusk](phone-1930.jpg)](phone-1930.jpg) | [![The caption on the wall and the card on the sheet](phone-live-1930.jpg)](phone-live-1930.jpg) |

The call frames for all six hours are in the [comparison](compare.html).

## Changed in this step

- The words and a still picture of the room come first. The 3D room is fetched and built behind them, then takes over. The nine still pictures follow the sun, so a visitor at dusk sees dusk.
- The room is built in short slices, so the page can be used while it loads.
- There are three quality levels. The page times the graphics chip for a fifth of a second and takes the finest level that can hold 60 frames a second. Phones always take the light one. `?quality=full`, `balanced` or `light` overrides it.
- Without a usable graphics chip the still picture stays, follows the clock, and the bell and call work as usual. The same happens if the chip is lost halfway.
- With reduced motion the camera, dust and grain hold still. The light still follows the clock.
- The bell, call log and GitHub link can all be reached and used with the keyboard. Focus stays on the button through a call, and Escape hangs up. Ringing, answering and the ending are announced. In a real call the captions are not read aloud, because they would talk over Xophie.
- Around dusk and dawn the wall behind the words is shaded a little, too softly to have an edge.
- “Increase contrast” puts the words on plain cards, and high contrast themes choose their own colours.
- The credit gives the full name, and GitHub opens the repository in a new tab.
- Nothing is drawn while the room is scrolled out of view.

## Fixed after the first set of frames

- Captions on a phone had a tight shadow around each letter at 19:30 and 23:00.
- With “Increase contrast” on a phone the call log was black on black.
- Xophie's greeting appeared in Georgia and changed typeface halfway.
- Hanging up right after an answer said that Xophie had not answered.

## Critique

- **06:30** — Calm, and the lamp gives it a centre. The plaster is cloudy in a regular way that a real wall would not be.
- **09:00** — The unlit globe is so clear that it reads as a glass ball. In a call it is still close to pure white.
- **12:30** — The flattest room of the six. The words carry more of the picture than the light does.
- **17:30** — The strongest frame. The small text crosses blind shadows, readable but busy. A fine diagonal grain shows in the sun on the stone and the phone.
- **19:30** — Much easier to read than before. Look for it and the wall around the headline is darker than the lamp would leave it.
- **23:00** — The window is almost black, so half of the picture has little to look at. The pale button outshines everything but the lamp.

The desk is still the most computer-made object: evenly spaced boards and a perfectly clean black line under the stone. The door glass is flat, the right-hand chair is cut off, and a broken white line of light runs under the desk phone. The appointment card is lit evenly in a room that is not. On a phone, small edges such as the telephone cord look slightly stepped.

## Speed

Measured on an Apple M2 with 8 GB of memory, on the production build.

| | Before | After |
| --- | --- | --- |
| First script | 984 kB | 34 kB, then 958 kB for the room |
| Words, this Mac | 0.28 s | 0.06–0.13 s |
| Room, this Mac | 1.8 s | 1.6–1.7 s |
| Frozen while loading, this Mac | 1.0 s in total | nothing over 0.05 s |
| Words, slowed phone | 0.49 s | 0.23 s |
| Still picture, slowed phone | none | 0.56 s |
| Room, slowed phone | 4.4 s | 4.1–4.2 s |
| Frozen while loading, slowed phone | 3.2 s in total | 0.19 s at most at a time |

The slowed phone is Chrome with a quarter of this Mac's processor speed and a 10 Mbit connection. Its graphics chip is still the Mac's.

| 2560 × 1440 | Picture drawn | Time for a full redraw |
| --- | --- | --- |
| Full | 2400 × 1350 | 13.3 ms |
| Balanced | 1920 × 1080 | 9.1 ms, estimated from its cost per pixel |

A frame has 16.7 ms. Over a 20 second call at 2560 × 1440, 1,199 of 1,200 frames arrived on time. The late one was the browser starting its sound system. With a real mouse, finger or keyboard that happens as the hand approaches: one pause of 0.13 s before the bell is pressed, and none after it.

No M1 was available. From the difference between the two chips the page should choose the balanced level there and take 12 to 13 ms.

## Reading contrast

The worst figure for each kind of text at a dozen times between 05:45 and 23:00, most of them around dusk and dawn, against the wall behind it. The target is 4.5 for small text and 3 for large.

| | Step 7 | Desktop | Phone |
| --- | --- | --- | --- |
| Headline | 2.6 | 4.9 | 5.6 |
| Introduction | 3.5 | 5.8 | on paper |
| Clock | 3.6 | 4.5 | on paper |

The logo dips to 4.2 at 18:15. Logos have no target.

## Checked

- In Chrome: six window sizes, zoom at 200, 300 and 400%, a phone held sideways, both contrast settings during a call, keyboard, touch, reduced motion, WebGL 2, no graphics chip and a lost one.
- In Safari's own engine on this Mac: WebGPU and WebGL 2, at 17:30.
- In Safari on a simulated iPhone 17 Pro: layout, a sample call and “Increase contrast”. The simulator cannot compare shadow depths, so it shows 17:30 without sunbeams. The same test passes in Safari's engine on the Mac.

Not checked: a real phone, a real M1, VoiceOver itself, and the sound of the bell.

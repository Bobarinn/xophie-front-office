# Step 7 · The words, the card and the log

[Switch between hours, calls and phones](compare.html) · [Live room](http://127.0.0.1:5193/)

Photographs of the page itself, words included. 1920 × 1200 · March 20, 2026 · 32° N, 78.5° W · UTC−5. The camera, date and framing match the earlier studies. In each call frame the sample call was played from the bell to the booking.

## Arriving

| 06:30 · Dawn | 09:00 · Morning |
| --- | --- |
| [![Dark lettering on a cool wall](0630.jpg)](0630.jpg) | [![Dark lettering on a clean white wall](0900.jpg)](0900.jpg) |
| **12:30 · Midday** | **17:30 · Golden hour** |
| [![Dark lettering in a bright, neutral room](1230.jpg)](1230.jpg) | [![Blind and plant shadows fall across the wall behind the words](1730.jpg)](1730.jpg) |
| **19:30 · Dusk** | **23:00 · Night** |
| [![Pale lettering on a blue wall](1930.jpg)](1930.jpg) | [![Pale lettering in a dark room lit by the lamp](2300.jpg)](2300.jpg) |

## The moment Xophie books

| 06:30 · Dawn | 09:00 · Morning |
| --- | --- |
| [![The booking caption, card and log at dawn](live-0630.jpg)](live-0630.jpg) | [![The booking caption, card and log in the morning](live-0900.jpg)](live-0900.jpg) |
| **12:30 · Midday** | **17:30 · Golden hour** |
| [![The booking caption, card and log at midday](live-1230.jpg)](live-1230.jpg) | [![The caption over blind shadows, with card and log](live-1730.jpg)](live-1730.jpg) |
| **19:30 · Dusk** | **23:00 · Night** |
| [![Pale caption, card and log at dusk](live-1930.jpg)](live-1930.jpg) | [![Pale caption, card and log at night](live-2300.jpg)](live-2300.jpg) |

## On a phone

| 17:30 | 17:30, booked | 19:30 | 19:30, booked |
| --- | --- | --- | --- |
| [![The title on the wall above a paper sheet](phone-1730.jpg)](phone-1730.jpg) | [![The caption on the wall and the card on the sheet](phone-live-1730.jpg)](phone-live-1730.jpg) | [![The same at dusk, with pale lettering](phone-1930.jpg)](phone-1930.jpg) | [![The same call at dusk](phone-live-1930.jpg)](phone-live-1930.jpg) |

## Changed in this step

- The headline is lettered on the bare wall between the passage and the plant. Its edges are worked out from the room, so it stays there on any screen. There is no header bar and no dark film over the picture.
- The lettering is dark by day and pale after dark. It reads the brightness of the wall behind it and changes once at dusk and once at dawn. Around each change the small words get a soft halo.
- The button and the brass bell are one control. The button becomes **Hang up** at once, keeps its size, and sinks by 3% when pressed.
- The local time sits beside the button with the state of the office. Opening hours are Monday to Friday, 08:00 to 17:00, and can be changed.
- During a call the captions replace the headline, one turn at a time. A sentence that is still growing is rewritten in place.
- The appointment card fills in as details arrive. A corrected time replaces the old one and nothing else moves. The log under it records what Xophie did, with times.
- On phones and tablets the button, card and log move to a sheet of paper at the bottom, and the picture shifts up so the bell stays in view. A phone held sideways has its own smaller arrangement.
- `mountFrontOffice(el, options)` places the whole thing in any page. A silent sample call of 27 seconds drives it for now.
- Portrait screens look slightly further left than before, so the plant clears the headline. The standing frames above are not affected.

## Fixed after the first set of frames

- On phones the title crossed the ceiling line and captions ran into the plant and lamp.
- A phone held sideways was almost covered by the sheet.
- The halo on large captions at 19:30 and 23:00 looked like a drop shadow.
- **Hang up** sat off centre in its button, and log times were indented under their heading.
- The card lines moved by a pixel or two when they were filled in.

## Critique

- **06:30** — The words give the empty, cloudy wall a purpose. The headline is the darkest thing in a soft room and looks printed on the picture more than on the plaster.
- **09:00** — Clear and easy to read. The globe is still close to pure white during a call.
- **12:30** — Still the flattest room of the six. The words now carry more of the picture than the light does.
- **17:30** — The strongest frame. Shadows cross the wall behind the small text, which stays readable but busy.
- **19:30** — The hardest hour for reading, because the wall is halfway between light and dark. See the figures below.
- **23:00** — Calm. The pale button is brighter than anything but the lamp and draws the eye first.

In a call the card and log cover much of the window and part of the plant. The card is the most obviously digital object: flat and evenly lit in a room that is neither. Lettering has no shadow or texture from the wall. On a tall phone the ceiling takes up a lot of the picture, and during a call the desk phone is out of view. The faults in the room noted in step 6 are unchanged: regular oak boards, a very clean black line beneath the stone, flat door glass and a chair cut off at the right.

## Reading contrast

Each figure compares the text with the wall behind it at 1440 × 900. The first is the worst 2% of the area and the second is the middle value. The usual target is 4.5 for small text and 3 for large.

| | 17:30 | 18:30 | 19:10 | 19:20 | 19:30 |
| --- | --- | --- | --- | --- | --- |
| Headline | 4.7 / 6.2 | 3.1 / 4.9 | 2.6 / 4.3 | 3.4 / 4.6 | 3.7 / 5.1 |
| Introduction | 5.3 / 8.1 | 4.7 / 6.6 | 3.9 / 5.7 | 3.5 / 5.3 | 4.2 / 6.0 |
| Clock | 6.5 / 10.8 | 6.6 / 7.4 | 5.3 / 5.8 | 3.6 / 4.2 | 4.4 / 5.2 |

From 06:30 to 17:30 the small text measured 4.8 or better in the hours checked. From about 19:00 to at least 19:30, and before 05:50 in the morning, its worst spots fall below target. Between 19:30 and 23:00 it was not measured. The button, card and log have their own backgrounds and do not change with the wall.

## Speed

At 19:30 on an Apple M2, in a 1440 × 900 window on a double-density screen, 1,229 frames during the call all arrived on time at 60 a second. A full redraw at 2560 × 1440 takes 13.2 ms standing and 12.2 ms at the counter, against 13.8 and 13.2 in step 6. No M1 was available.

## Checked

In a headless copy of Chrome: keyboard focus, Enter and Escape, touch, a double click, the brass bell, hanging up while ringing and mid-call, ringing again, a corrected card, thirty log entries at once, a very long caption, Saturday hours, removing the office from the page and mounting it again, reduced motion and WebGL 2. The call, captions, card and log also work when the room cannot be drawn. The words offered to screen readers were read from the page. Nobody has yet used it with VoiceOver, on a real phone or in Safari, and nobody has listened to the bell.

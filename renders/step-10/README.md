# Step 10 · Final polish and the website

[Switch between hours, calls and phones](compare.html) · [Step 9](../step-09/README.md)

Photographs of the page itself, words included. 1920 × 1200 · March 20, 2026 · 32° N, 78.5° W · UTC−5. The camera, date and framing match the earlier studies. In each call frame the sample call was played from the bell to the booking.

## Arriving

| 06:30 · Dawn | 09:00 · Morning |
| --- | --- |
| [![Dark lettering on a cool wall](0630.jpg)](0630.jpg) | [![Dark lettering on a clean white wall](0900.jpg)](0900.jpg) |
| **12:30 · Midday** | **17:30 · Golden hour** |
| [![Dark lettering in a bright, neutral room](1230.jpg)](1230.jpg) | [![Blind and plant shadows fall across the wall behind the words](1730.jpg)](1730.jpg) |
| **19:30 · Dusk** | **23:00 · Night** |
| [![Pale lettering on a softly darkened wall](1930.jpg)](1930.jpg) | [![Pale lettering in a dark room, with trees and a lit house outside](2300.jpg)](2300.jpg) |

## During a call

| 09:00 | 17:30 | 23:00 |
| --- | --- | --- |
| [![The view from the counter in the morning](live-0900.jpg)](live-0900.jpg) | [![The view from the counter at golden hour](live-1730.jpg)](live-1730.jpg) | [![The view from the counter at night](live-2300.jpg)](live-2300.jpg) |

The rest, and the phone, are in the [comparison](compare.html).

## Changed in the room

Each of these came from the critique in Step 9.

- The unlit globe is opal glass now, not a clear ball. It scatters daylight and blurs what it reflects.
- The night window has something in it: trees and a lawn caught by the street lamp, and lit windows in a house beyond.
- The gap under the stone was pure black at every hour. It is a dark wood tone that takes the light of the room.
- The broken white line under the desk phone is gone.
- The door glass gets darker toward the floor instead of being one flat colour.
- Shadow edges are smoother, which removes most of the diagonal grain at 17:30. It made no measurable difference to the time a frame takes.

## Changed on the page

- In a short window, such as a browser on a 1366 × 768 laptop, the name ran off the top edge. There is a tighter setting for these now, checked in eleven window sizes from 1100 × 640 to 1920 × 945.
- “GitHub” no longer starts with a small indent when it falls on a line of its own, and “Dr.” stays on the same line as the name.

## On the website

- `npm run site` builds the office into the Xophie website, where it is the whole homepage. It is the same code that is tested here.
- The words appear before the rest of the website's code is ready.
- The call pass is served by the website itself, with the same limits.
- Analytics on the website cannot read what callers say.
- Links to the site show the golden hour picture.

## Critique

- **06:30** — Calm and believable. The plaster is still cloudy in a regular way that a real wall would not be.
- **09:00** — The globe finally reads as glass with a lamp inside. In a call, lit in full daylight, it is still close to pure white.
- **12:30** — Still the flattest room of the six. There is little direct sun, and the words carry more of the picture than the light does.
- **17:30** — Still the strongest frame. The small text crosses blind shadows, readable but busy. On the leftmost boards of the desk the light has small wavy edges, easiest to see during a call.
- **19:30** — The wall around the headline is a little darker than the lamp would leave it, if you look for it.
- **23:00** — The window has depth now. The trees are soft shapes more than leaves, and the lit house is a plain orange patch when seen up close.

What still looks computer-made at every hour: the boards of the desk are evenly spaced and all equally clean, nothing in the room is worn or out of place, and the right-hand chair is cut off by the edge. The appointment card is lit evenly in a room that is not. On a phone, small edges such as the telephone cord look slightly stepped.

## Speed

Measured on an Apple M2 with 8 GB of memory, on production builds. The slowed phone is Chrome with a quarter of this Mac's processor speed and a 10 Mbit connection. Its graphics chip is still the Mac's.

| | Here | In the website |
| --- | --- | --- |
| Words, slowed phone | 0.19 s | 0.35–0.39 s, from 0.89 s before the early start |
| Room, slowed phone | 4.0–6.1 s | 4.2–6.9 s |
| Words, this Mac | 0.06–0.13 s, from Step 9 | 0.14 s, before the early start |
| Room, this Mac | 1.6–1.7 s, from Step 9 | 1.6 s, or 2.5–3.4 s when the Mac was low on memory |

Right after a large build, with the Mac short of memory, one load in eleven had no room after 10 seconds. The words, the still picture and the bell were there. The 31 loads after that all had their room within 3.5 seconds.

At 2400 × 1350 a full redraw took 12.3 to 12.6 ms at 17:30 and 10.7 to 10.9 ms at 09:00. A frame has 16.7 ms.

## Checked

- In the website's production build: one room is opened, and it closes completely when you leave for another page and return, three times over. A sample call, hanging up, the keyboard order, reduced motion and no graphics chip all behave as they do here.
- Reading contrast at twelve times of day on a desktop. The lowest is 5.3 for small text, where the target is 4.5, and 4.9 for the headline, where it is 3.
- The call pass: given to the website's own page, refused to other sites and to requests without an origin, and refused cleanly when the settings are missing. The bell then plays the sample call.

Not checked: a real phone, a real M1, VoiceOver itself, and a real call through the website.

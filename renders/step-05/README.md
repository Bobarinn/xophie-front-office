# Step 5 · Light, air and lens

[Compare Step 4 and Step 5](compare.html) · [Live room](http://127.0.0.1:5193/?review=1)

The comparison opens with Step 4 to the left and Step 5 to the right. Drag the divider or focus it and use the arrow keys.

WebGPU · 1920 × 1200 · 1.56 m camera · March 20, 2026 · 32° N, 78.5° W · UTC−5. The camera, date and framing match the earlier studies. Exposure and white balance are now set for each hour, so brightness is not directly comparable with Step 4.

| 06:30 · Dawn | 09:00 · Morning |
| --- | --- |
| [![A cool room with the lamp still lit and a strip of early sun on the chairs](0630.jpg)](0630.jpg) | [![Clean white light, with blind and branch shadows on the stone](0900.jpg)](0900.jpg) |
| **12:30 · Midday** | **17:30 · Golden hour** |
| [![A bright, neutral room with short slat shadows by the lamp](1230.jpg)](1230.jpg) | [![Amber sun carries the plant and blinds onto the wall](1730.jpg)](1730.jpg) |
| **19:30 · Dusk** | **23:00 · Night** |
| [![A blue room and window around a pool of lamplight](1930.jpg)](1930.jpg) | [![Streetlight through the blinds on a dark wall, with stars outside](2300.jpg)](2300.jpg) |

## Changed in this step

- Light bounces. Sun, sky and lamplight reflect between the floor, walls, ceiling and desk, and pick up their colour.
- Sunbeams through the blinds, with fine dust that shows only inside a beam.
- A slight glow around bright areas, gentle blur behind the desk, vignette and fine grain.
- Exposure and white balance for each hour. 17:30 is less orange and the desk keeps its oak colour at 19:30.
- The four faults left from Step 4: the stepped sun strip at 06:30, the spotless wall and leaves, the blurred trees and the bright line in the top rail of the blinds.

## Speed

Full cost of one frame at 2560 × 1440, median, on an Apple M2 with a 10-core GPU:

| | 06:30 | 09:00 | 12:30 | 17:30 | 19:30 | 23:00 |
| --- | --- | --- | --- | --- | --- | --- |
| WebGPU, ms | 11.1 | 11.5 | 11.4 | 12.9 | 13.1 | 12.8 |

Step 4 took about 30 ms on the same machine. When nothing moves, only dust and grain are redrawn, at about 30 frames a second and 1.8 ms each.

60 frames a second allows 16.7 ms. No M1 was available. Scaling by GPU size suggests 15 to 18 ms there, so the evening hours may fall just short while the camera moves. The WebGL 2 fallback takes 18 to 20 ms on the M2.

## Critique

- **06:30** — Cool and quiet, and the lamp belongs. The broad patches in the plaster are a little too cloudy here, closer to suede than lime.
- **09:00** — Finally a bright morning. The large wall is still empty, and the light on it is very even.
- **12:30** — The most improved frame. The oak boards are too regular in width and tone, and every edge in the room is perfect.
- **17:30** — The strongest frame. The sunbeams are faint in a still and the dust is almost invisible. The cabinet on the left is still the reddest thing in the picture.
- **19:30** — The best balance of lamp and window. The street shadow on the wall is so soft that it could be mistaken for a stain.
- **23:00** — Readable without losing the night. The upper wall is lit more evenly than one lamp and one ceiling fitting would manage.

Across the set, the black line beneath the stone is too clean, the door glass at the end of the passage is a flat white strip, and the desk has no sign of use. The front chair is still cropped by the frame. The trees are a painted backdrop, which will show if the camera moves far.

WebGL 2 matches WebGPU within two levels out of 255 at 09:00, 17:30 and 23:00. At phone size the lamp, bell and plant stay in frame and the desk phone is cut off at the left. With reduced motion the dust and grain hold still.

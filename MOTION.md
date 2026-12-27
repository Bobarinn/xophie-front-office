# Motion for Xophie’s public website

Design notes for the landing page and its call demo. Step 6 built the bell, the camera move and the speaking lamp. Step 7 built the captions, the card, the log and the button. The bell now reaches a live agent, so no voices were recorded. Timings are starting points for testing.

The bell signals a visitor’s action. The globe tells us when Xophie is speaking. The card shows what she accomplished. Give each its own moment and keep the rest of the scene quiet.

## Thirteen interaction patterns

| # | Pattern | Where it fits |
| --- | --- | --- |
| 1 | Button press | On press, scale the visible face to 97% over 80 ms. On release, let it settle back over 180 ms with one small rebound. Keep its hit area fixed. |
| 2 | Sliding tab indicator | Move one highlight between the six time controls in the review view. Update selection and focus immediately. |
| 3 | Number count-up | Reserve for a meaningful total. Show the clock, appointment times, phone numbers and timestamps accurately from the first frame. |
| 4 | Expanding cards | Open the appointment card from its anchored corner. Reserve the space for its fields so each new detail leaves earlier lines in place. |
| 5 | Magnetic buttons | If tested, move only the inner bell icon by at most 2 px on a precise pointer. Skip it when camera parallax is active. Keep the click target still. |
| 6 | Cursor spotlight | Use a small change in the brass highlight when pointing at the bell. Keep the room’s light attached to the window and lamp. |
| 7 | Icon morph | Ease the bell icon into the call control when the action changes. Update the visible label and accessible name at once. |
| 8 | Expanding buttons | Reveal secondary labels on hover and keyboard focus. Keep primary actions such as “Ring the bell” and “Hang up” visible, including on touch. |
| 9 | Directional slides | For a sequence, bring the next view in from the right and the previous one from the left. A rightward swipe goes back. Mirror the mapping for right-to-left layouts. |
| 10 | Sorting | If a sortable list is added, move each row from its old position to its new one. Keep the call log chronological. |
| 11 | Drag and drop | For future editable lists, let neighbors make space as an item moves. Provide keyboard and tap alternatives. The demo has no need for dragging. |
| 12 | Interruptible motion | Retarget an animation from its current position and speed. Hanging up during the camera move should immediately reverse the move and cancel queued demo events. |
| 13 | Animated undo | For reversible local actions, keep the item’s identity and original neighbors, then restore it to the same spot with focus. Never imply an ended call or a real booking was reversed by an animation. |

## How one call should feel

1. **Idle.** Keep the camera level. Ease pointer parallax over a few centimetres on desktop. The sun moves with local time. Give the lamp a steady base brightness appropriate to the hour.
2. **Ringing.** One activation from the physical bell, HTML button or keyboard runs the same action. The plunger dips a few millimetres and the ring sounds at contact. Let the camera lower toward the counter over roughly 750 ms. Make cancellation available immediately.
3. **Live.** Let Xophie’s own audio drive the glow through `setVoiceLevel`. Try a 60 ms rise and a 220 ms fall to smooth syllables. During the caller’s turn, return to the base glow. Use one caption area and show each utterance as a readable phrase. The log records actions, avoiding a second transcript.
4. **Booking.** Fill the card as details arrive. Let a corrected time replace the old value in place. Show confirmation only when the booking event arrives. Avoid playing the sample call again elsewhere on the page.
5. **Ended.** Stop speech and pending cues immediately. Ease back to the visitor view and leave the result readable until the visitor starts another demo.

## Accessibility and review

- Under `prefers-reduced-motion`, keep the camera still, remove spatial transitions, and show state changes directly. Keep the clock and lighting current. Use a steady speaking indication in place of pulsing.
- Keep keyboard focus visible and stable. Make actions usable during transitions. Announce meaningful state changes once, without announcing clock ticks, animation frames or voice levels.
- Check touch, keyboard, rapid presses, ending mid-ring, restarting during the return, and receiving a correction while the card is opening. Verify that one activation produces one call.
- Check the bell silhouette and speaking glow at all six review times. In bright daylight the lamp still needs a readable response. At night it should retain the shape of the glass.

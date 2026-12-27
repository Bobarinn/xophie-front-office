import type { Change, Phase } from './call';
import { isOpen, officeHours, type Hours } from './hours';
import { clearance } from './overlay/placement';
import { lettering } from './overlay/lettering';
import { overlay } from './overlay/overlay';
import { logClock } from './overlay/words';
import { standing } from './framing';
import { graphics } from './graphics';
import { poster } from './poster';
import { named } from './quality';
import type { Room } from './room';
import { sampleCall } from './sample-call';
import { visit } from './visit';
import { watch as clockwork } from './watch';

export type { Hours, Phase };
export type Appointment = {
  patient?: string;
  reason?: string;
  when?: string;
  provider?: string;
  status?: string; // the stamp, such as Held or Booked
};

export type FrontOffice = {
  readonly phase: Phase;
  // How loud Xophie is right now, 0 to 1. Drives the lamp.
  setVoiceLevel(level: number): void;
  // One turn of speech. Pass the whole turn again as it grows, and it is
  // rewritten in place.
  pushCaption(who: string, text: string): void;
  pushLogEntry(text: string): void;
  // Only the fields given are changed. A corrected value replaces the old one.
  setAppointment(fields: Appointment): void;
  setPhase(phase: Phase): void;
  destroy(): void;
};

type Line = { text: string; links?: Record<string, string> };
// `notice` is a second line for anything a caller should know first.
export type Credit = Line & { notice?: Line };

export type FrontOfficeOptions = {
  practice?: string;
  hours?: Hours;
  // The sentence that asks a visitor to ring.
  invitation?: string;
  // Who made this, in small type under the invitation.
  credit?: Credit;
  // The call can be heard, so a screen reader should not read the captions out.
  voiced?: boolean;
  // A visitor rang. Start a call here and drive the office with the handle.
  // `signal` aborts when the call ends for any reason, including a hang-up.
  // Without this the bell plays the sample call.
  onRing?: (office: FrontOffice, signal: AbortSignal) => void;
  // time, date, lat, lon, tz, solar, webgl and quality, as in the page address.
  params?: URLSearchParams;
  // For the review tools.
  review?: boolean;
  onRoom?: (room: Room, clock: ReturnType<typeof clockwork>, office: FrontOffice) => void;
};

export function mountFrontOffice(el: HTMLElement, options: FrontOfficeOptions = {}): FrontOffice {
  const {
    practice = 'Brightside Dental',
    hours = officeHours,
    invitation = 'Ring the bell and hear it for yourself.',
    credit,
    voiced = false,
    onRing = sampleCall,
    params = new URLSearchParams(),
    review = false,
  } = options;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const watch = clockwork(params, review);
  const page = overlay(el, { practice, invitation, credit, voiced });
  const closing = new AbortController();
  const { signal } = closing;
  let room: Room | undefined,
    answered = 0;

  const guest = visit({ frame: page.root, bell: page.brass, button: page.button, still, changed, signal });
  function changed(change: Change) {
    const length = answered ? performance.now() - answered : 0;
    if (change.phase === 'ringing') watch.mark();
    if (change.phase === 'live') answered = performance.now();
    if (change.phase === 'ended' || change.phase === 'idle') answered = 0;
    page.setPhase(change, length);
    if (change.phase === 'live') page.timer(0);
    settle();
    room?.judgeSoon();
    // Only a visitor's own press starts a call. A page that sets the phase
    // itself is already in charge of one.
    if (change.phase === 'ringing' && change.byVisitor) onRing(office, guest.call.signal);
  }

  const office: FrontOffice = {
    get phase() {
      return guest.call.phase;
    },
    setVoiceLevel: guest.setVoiceLevel,
    pushCaption: (who, text) => page.caption(who, text),
    pushLogEntry: (text) => page.log(text, logClock(watch.stamp())),
    setAppointment: (fields) => page.card(fields),
    setPhase: guest.call.setPhase,
    destroy() {
      closing.abort();
      guest.call.setPhase('idle');
      clearInterval(second);
      clearInterval(hourly);
      sized.disconnect();
      page.destroy();
    },
  };

  function tell() {
    const { minutes, day } = watch.now();
    page.clock(minutes, isOpen(hours, day.date, minutes));
    if (answered) page.timer(performance.now() - answered);
  }
  tell();
  const second = window.setInterval(tell, 500);

  // The still picture, and lettering to suit it, until the room is drawn. If it
  // never is, the picture still follows the clock.
  const picture = poster(page.poster, () => {
    if (room) return;
    const light = picture.light(page.area());
    if (light) page.letter(lettering(light.dark, light.light, page.tone));
  });
  let looked = -Infinity;
  function paint() {
    if (room || performance.now() - looked < 20000) return;
    looked = performance.now();
    const { minutes, day } = watch.now();
    page.wall(picture.look(day, minutes));
  }
  paint();
  const hourly = window.setInterval(paint, 5000);

  // Keep the bell in sight above the sheet on narrow screens. Where motion is
  // reduced the picture takes the position it needs for a call from the start.
  function settle(atOnce = false) {
    const w = page.root.clientWidth,
      h = page.root.clientHeight;
    if (!w || !h) return;
    const lean = guest.call.busy && !still.matches ? 1 : 0;
    const raise = clearance(w, h, lean, page.edge(still.matches || undefined));
    guest.setRaise(raise, atOnce);
    page.settle(w, h, lean, raise);
    if (room) return;
    picture.fit(w, h, raise);
    page.follow({ ...standing, raise });
  }
  function fit() {
    page.place(page.root.clientWidth, page.root.clientHeight);
    settle(true);
  }
  const sized = new ResizeObserver(fit);
  sized.observe(page.root);
  still.addEventListener('change', fit, { signal });
  // The sheet is as tall as its words, which change size when the type arrives.
  void document.fonts.ready.then(() => signal.aborted || fit());
  fit();

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && guest.call.busy) guest.call.hangUp();
    },
    { signal },
  );

  // The words come first. The room is a much larger download, so ask for it
  // once they are on the screen and the still picture is on its way.
  async function draw() {
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    const backend = await graphics(params.has('webgl'));
    if (signal.aborted) return;
    if (!backend) return console.info('No graphics chip to draw the room with. The still picture stays.');
    const { openRoom } = await import('./room');
    if (signal.aborted) return;
    room = await openRoom({
      frame: page.root,
      canvas: page.canvas,
      guest,
      still,
      watch,
      backend,
      tier: named(params.get('quality')),
      signal,
      moved: page.follow,
      words: page.area,
      wall: ({ dark, light }) => page.letter(lettering(dark, light, page.tone)),
      lost() {
        room = undefined;
        delete page.root.dataset.ready;
        looked = -Infinity;
        paint();
        settle(true);
      },
    });
    page.root.dataset.ready = room.backend;
    page.root.dataset.quality = room.tier.name;
    room.onLook(tell);
    options.onRoom?.(room, watch, office);
  }
  // The words, the bell and the call work without the room.
  draw().catch((error) => signal.aborted || console.error('The room could not be drawn.', error));
  return office;
}

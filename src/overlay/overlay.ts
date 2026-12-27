import './fonts.css';
import './overlay.css';
import type { Change, Phase } from '../call';
import type { Appointment, Credit } from '../front-office';
import { lettering, luminance, type Tone } from './lettering';
import { bellArea, onWall, place, type Layout } from './placement';
import type { View } from '../framing';
import { continues, duration, tail, wallClock } from './words';

type Copy = { practice: string; invitation: string; credit?: Credit; voiced: boolean };

const rows = [
  ['patient', 'Patient'],
  ['reason', 'Reason'],
  ['when', 'When'],
  ['provider', 'With'],
] as const;

const icon = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6"
  stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="xo-icon-bell"><path d="M4.5 16a7.5 7.5 0 0 1 15 0"/><path d="M3 16h18"/><path d="M5 19.5h14"/><path d="M12 8.5V6"/><path d="M10.2 6h3.6"/></g>
  <g class="xo-icon-phone"><path d="M2.9 14.2c5.4-5 12.8-5 18.2 0 .5.5.5 1.2.1 1.7l-1.3 1.5c-.4.4-1 .5-1.5.2l-2.5-1.3c-.4-.2-.7-.7-.7-1.2v-1.7c-2-.6-4.4-.6-6.4 0v1.7c0 .5-.3 1-.7 1.2l-2.5 1.3c-.5.3-1.1.2-1.5-.2l-1.3-1.5c-.4-.5-.4-1.2.1-1.7Z"/></g>
</svg>`;

const template = `
  <img class="xo-poster" alt="" decoding="async" fetchpriority="high" />
  <canvas class="xo-room" role="img" aria-label="A small dental reception. A brass bell, a globe lamp and a phone stand on a curved oak counter, and light falls through the blinds."></canvas>
  <div class="xo-brass" aria-hidden="true"></div>
  <div class="xo-words">
    <div class="xo-wall">
      <p class="xo-mark">xophie</p>
      <h1 class="xo-title">The front desk <br>never closes.</h1>
      <div class="xo-caption"></div>
    </div>
    <div class="xo-ask">
      <p class="xo-intro">Xophie answers the phone for dental offices, books into the schedule, and writes down everything it did. <span></span></p>
      <p class="xo-credit" hidden></p>
      <div class="xo-act">
        <button class="xo-bell" type="button"><span class="xo-face">${icon}<span class="xo-label">Ring the bell</span></span></button>
        <p class="xo-now"><time></time><span class="xo-status"></span><span class="xo-more"></span></p>
      </div>
    </div>
  </div>
  <section class="xo-record" aria-label="What Xophie did on this call" hidden>
    <div class="xo-card">
      <header><h2>Appointment card</h2><p class="xo-practice"></p><span class="xo-stamp" hidden></span></header>
      <dl>${rows.map(([key, name]) => `<div><dt>${name}</dt><dd data-field="${key}"></dd></div>`).join('')}</dl>
    </div>
    <div class="xo-log">
      <header><h2>Call log</h2><span class="xo-timer" aria-hidden="true"></span></header>
      <ol tabindex="0" aria-label="Call log"></ol>
    </div>
  </section>
  <div class="xo-aside" role="log" aria-live="polite" aria-relevant="additions"></div>`;

const labels: Record<Phase, string> = {
  idle: 'Ring the bell',
  ringing: 'Hang up',
  live: 'Hang up',
  ended: 'Ring again',
};

// Keeps new-patient, or Dr. and a name, on one line.
const whole = (text: string) =>
  text.replace(/(\p{L})-(?=\p{L})/gu, '$1\u2060-\u2060').replace(/\bDr\. /g, 'Dr.\u00a0');

function creditLine(line: HTMLElement, { text, links = {} }: Credit) {
  line.append(text);
  for (const [name, address] of Object.entries(links)) {
    const link = document.createElement('a');
    link.href = address;
    link.textContent = name;
    // A new tab, so that following it does not hang up on a call.
    link.target = '_blank';
    link.rel = 'noopener';
    const warning = document.createElement('span');
    warning.className = 'xo-unseen';
    warning.textContent = ' (opens in a new tab)';
    link.append(warning);
    line.append(' ', link);
  }
}

export function overlay(el: HTMLElement, { practice, invitation, credit, voiced }: Copy) {
  const root = document.createElement('div');
  root.className = 'xo';
  root.dataset.phase = 'idle';
  root.dataset.tone = 'pale';
  root.innerHTML = template;
  const find = <E extends HTMLElement>(name: string) => root.querySelector<E>(name)!;
  const title = find('.xo-title'),
    intro = find('.xo-intro'),
    act = find('.xo-act'),
    captions = find('.xo-caption'),
    ask = find('.xo-ask'),
    bell = find<HTMLButtonElement>('.xo-bell'),
    label = find('.xo-label'),
    clock = find<HTMLTimeElement>('.xo-now time'),
    status = find('.xo-status'),
    more = find('.xo-more'),
    record = find('.xo-record'),
    stamp = find('.xo-stamp'),
    entries = find('.xo-log ol'),
    timer = find('.xo-timer'),
    aloud = find('.xo-aside');
  find('.xo-practice').textContent = practice;
  find('.xo-intro span').textContent = invitation;
  if (credit) {
    const line = find('.xo-credit');
    line.hidden = false;
    creditLine(line, credit);
    if (credit.notice) {
      const notice = document.createElement('span');
      creditLine(notice, credit.notice);
      line.append(' ', notice);
    }
  }
  el.append(root);

  let phase: Phase = 'idle',
    open = false,
    layout: Layout = 'wide',
    said: { who: string; text: string; node: HTMLElement } | undefined,
    pending: { id: number; text: string } | undefined;

  // Heard once each and in order by a screen reader. A caption that is still
  // growing waits until the speaker pauses. In a call with a voice they are not
  // read out at all: that would talk over the voice, and the microphone would
  // hear it. They can still be read on the page or in braille.
  function announce(text: string) {
    const line = document.createElement('p');
    line.textContent = text;
    aloud.append(line);
    while (aloud.childElementCount > 12) aloud.firstElementChild!.remove();
  }
  function settle() {
    if (!pending) return;
    clearTimeout(pending.id);
    announce(pending.text);
    pending = undefined;
  }

  function show(who: string, text: string, kind: 'speech' | 'note') {
    const node = document.createElement('div');
    node.className = 'xo-line';
    node.dataset.kind = kind;
    const speaker = document.createElement('p'),
      body = document.createElement('p');
    speaker.textContent = who;
    body.textContent = whole(text);
    node.append(speaker, body);
    clear();
    captions.append(node);
    return node;
  }
  function clear() {
    for (const old of captions.children) {
      if (old.classList.contains('is-leaving')) continue;
      old.classList.add('is-leaving');
      setTimeout(() => old.remove(), 180);
    }
    said = undefined;
  }

  function set(sizes: Record<string, number>) {
    for (const [name, size] of Object.entries(sizes)) root.style.setProperty('--' + name, size.toFixed(1) + 'px');
  }
  function write(at: HTMLElement, text: string) {
    if (at.textContent !== text) at.textContent = text;
  }
  function sign() {
    const busy = phase === 'ringing' ? 'Ringing line 1' : phase === 'live' ? 'On line 1' : '';
    write(status, busy || (open ? 'Open' : 'Closed'));
    write(more, busy ? '' : open ? ', Xophie takes the overflow' : ', Xophie is answering');
  }
  // On a sheet the record is there from the first ring, so the sheet takes its
  // place once. Beside the picture it arrives with the answer.
  function file() {
    if (phase === 'ended') record.hidden = !entries.childElementCount;
    else record.hidden = !(phase === 'live' || (phase === 'ringing' && layout === 'stacked'));
  }

  return {
    root,
    canvas: find<HTMLCanvasElement>('.xo-room'),
    poster: find<HTMLImageElement>('.xo-poster'),
    brass: find('.xo-brass'),
    button: bell,

    setPhase({ phase: next, byVisitor }: Change, length: number) {
      const answered = phase === 'live';
      phase = next;
      root.dataset.phase = next;
      label.textContent = labels[next];
      if (next === 'ringing' || next === 'live') bell.setAttribute('aria-keyshortcuts', 'Escape');
      else bell.removeAttribute('aria-keyshortcuts');
      sign();
      if (next === 'ringing' || next === 'idle') {
        settle();
        clear();
        entries.replaceChildren();
        timer.textContent = '';
        stamp.hidden = true;
        stamp.textContent = '';
        for (const field of record.querySelectorAll('dd')) field.replaceChildren();
      }
      if (next === 'ringing') {
        announce('Ringing.');
        // Fetch the lettering for captions now, so the greeting does not change type halfway.
        void document.fonts.load('italic 28px Newsreader').catch(() => {});
      }
      if (next === 'live') announce('Xophie answered.');
      if (next === 'ended') {
        settle();
        const kept = entries.childElementCount > 0;
        if (length) timer.textContent = duration(length);
        const heading = length ? 'Call ended, ' + duration(length) : 'Call ended';
        const text = !kept
          ? (byVisitor ? 'You hung up' : 'The call ended') +
            (answered ? ' before anything was written down.' : ' before Xophie answered.')
          : byVisitor
            ? 'You hung up. The log keeps what happened so far.'
            : 'Nothing went to voicemail. Everything in the log was written during the call.';
        show(heading, text, 'note');
        announce(heading + '. ' + text);
      }
      file();
    },

    caption(who: string, full: string) {
      const text = tail(full);
      if (!text) return;
      if (said && said.who === who && continues(said.text, full)) {
        said.text = full;
        write(said.node.lastElementChild as HTMLElement, whole(text));
        if (pending) clearTimeout(pending.id);
      } else {
        settle();
        const node = show(who, text, 'speech');
        said = { who, text: full, node };
      }
      if (voiced) return;
      pending = { id: window.setTimeout(settle, 700), text: `${who}: ${full.trim()}` };
    },

    log(text: string, stamp: string) {
      const line = document.createElement('li'),
        time = document.createElement('time');
      time.textContent = stamp;
      line.append(time, ' ', text);
      entries.append(line);
      entries.scrollTop = entries.scrollHeight;
    },

    card(fields: Appointment) {
      for (const [key] of rows) {
        const value = fields[key];
        if (value === undefined) continue;
        const field = record.querySelector(`[data-field=${key}]`)!;
        if (field.textContent === value) continue;
        const written = document.createElement('span');
        written.textContent = value;
        field.replaceChildren(...(value ? [written] : []));
      }
      if (fields.status !== undefined && fields.status !== stamp.textContent) {
        // Replayed, so the stamp comes down again for a new status.
        stamp.textContent = fields.status;
        stamp.hidden = !fields.status;
        stamp.dataset.status = fields.status.toLowerCase();
        stamp.getAnimations().forEach((a) => (a.cancel(), a.play()));
      }
    },

    clock(minutes: number, isOpen: boolean) {
      write(clock, wallClock(minutes));
      open = isOpen;
      sign();
    },
    timer(length: number) {
      timer.textContent = duration(length);
    },

    // Keep the clickable area over the bell as the camera moves.
    follow(view: View) {
      const { x, y, width, height } = bellArea(root.clientWidth, root.clientHeight, view);
      const { style } = find('.xo-brass');
      style.width = width.toFixed(1) + 'px';
      style.height = height.toFixed(1) + 'px';
      style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    },

    get tone() {
      return root.dataset.tone as Tone;
    },
    // The wall before there is any picture of it.
    wall(colour: string) {
      root.style.backgroundColor = colour;
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
      const level = luminance(r, g, b);
      this.letter(lettering(level, level));
    },
    letter({ tone, lift }: { tone: Tone; lift: number }) {
      root.dataset.tone = tone;
      root.style.setProperty('--lift', lift.toFixed(2));
    },

    place(w: number, h: number) {
      const spot = place(w, h);
      layout = root.dataset.layout = spot.layout;
      const { left, top, width, height, lamp } = spot;
      // The window of a small laptop leaves little wall to write on.
      root.toggleAttribute('data-snug', layout === 'wide' && height < 365);
      if (layout !== 'stacked') set({ left, top, width, height });
      set({ lamp });
      file();
      entries.scrollTop = entries.scrollHeight;
    },
    // On a sheet: put the title, or the captions that follow it, on the part of
    // the wall that is free from where the camera is about to be.
    settle(w: number, h: number, lean: number, raise: number) {
      if (layout !== 'stacked') return;
      const { left, top, width, height } = onWall(w, h, lean, raise);
      if (phase === 'idle') set({ left, top, width, height });
      else set({ 'said-left': left, 'said-top': top, 'said-width': width });
    },
    // Top edge of the sheet over the bottom of the picture, now or in a call.
    edge(inCall = phase !== 'idle') {
      if (layout !== 'stacked') return Infinity;
      if (!inCall || phase !== 'idle') return record.hidden ? ask.offsetTop : record.offsetTop;
      root.dataset.phase = 'live';
      record.hidden = false;
      const top = record.offsetTop;
      root.dataset.phase = phase;
      record.hidden = true;
      return top;
    },
    // The smallest words on the wall, in pixels from the top left of the
    // picture. If these can be read, the title can.
    area() {
      const from = root.getBoundingClientRect();
      const said = captions.lastElementChild ?? title;
      const all = layout === 'stacked' ? [phase === 'idle' ? title : said] : [phase === 'idle' ? intro : said, act];
      const boxes = all.map((node) => node.getBoundingClientRect()).filter((box) => box.width);
      const x = Math.min(...boxes.map((box) => box.left)),
        y = Math.min(...boxes.map((box) => box.top));
      return {
        x: x - from.x,
        y: y - from.y,
        w: Math.max(...boxes.map((box) => box.right)) - x,
        h: Math.max(...boxes.map((box) => box.bottom)) - y,
      };
    },
    destroy() {
      if (pending) clearTimeout(pending.id);
      root.remove();
    },
  };
}
export type Overlay = ReturnType<typeof overlay>;

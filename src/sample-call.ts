import { later } from './call.ts';
import { murmur } from './murmur.ts';
import type { FrontOffice, Appointment } from './front-office.ts';

type Moment = {
  at: number; // milliseconds after the bell
  answer?: true;
  end?: true;
  log?: string[];
  card?: Appointment;
  say?: [who: string, text: string];
  speech?: number; // how long Xophie's lamp follows an imagined voice
};
const xophie = 'Xophie',
  caller = 'Caller';

export const script: Moment[] = [
  {
    at: 1600,
    answer: true,
    log: ['Call answered, line 1'],
    say: [xophie, 'Thanks for calling Brightside Dental, this is Xophie. How can I help?'],
    speech: 3400,
  },
  { at: 5400, say: [caller, 'Hi, I chipped a tooth at dinner. Can someone see me tomorrow?'] },
  {
    at: 8900,
    log: ['Reason: chipped tooth'],
    card: { reason: 'Chipped tooth' },
    say: [xophie, 'I’m sorry, that’s no fun. Is it hurting, or is it more of a rough edge?'],
    speech: 3600,
  },
  { at: 12900, say: [caller, 'Just a rough edge.'] },
  {
    at: 14600,
    log: ['Triage: not urgent, next-day visit', 'Schedule read: 9:40 AM open'],
    card: { when: 'Tomorrow, 9:40 AM', provider: 'Dr. Okafor', status: 'Held' },
    say: [xophie, 'Good. Dr. Okafor has an opening tomorrow at 9:40. Should I hold it for you?'],
    speech: 4200,
  },
  { at: 19200, say: [caller, 'Yes, please. It’s Maya Reyes.'] },
  {
    at: 21600,
    log: ['Patient: Maya Reyes, new', 'Appointment booked'],
    card: { patient: 'Maya Reyes', status: 'Booked' },
    say: [
      xophie,
      'You’re booked, Maya. Tomorrow at 9:40 with Dr. Okafor. I’ll text you the address and a new-patient form.',
    ],
    speech: 4400,
  },
  { at: 26200, log: ['Confirmation text queued'] },
  { at: 27300, log: ['Audit entry written'] },
  { at: 28600, end: true },
];

// A scripted call that drives the office through the same handle a real one
// would use. The voices are still to come, so the lamp follows an imagined one.
export function sampleCall(office: FrontOffice, signal: AbortSignal) {
  script.forEach((moment, i) =>
    later(signal, moment.at, () => {
      if (moment.answer) office.setPhase('live');
      for (const line of moment.log ?? []) office.pushLogEntry(line);
      if (moment.card) office.setAppointment(moment.card);
      if (moment.say) office.pushCaption(...moment.say);
      if (moment.speech) speak(moment.speech, 71 + i * 977);
      if (moment.end) office.setPhase('ended');
    }),
  );
  function speak(length: number, seed: number) {
    const voice = murmur(length, seed);
    const start = performance.now();
    const follow = () => {
      const time = performance.now() - start;
      office.setVoiceLevel(time < length ? voice(time) : 0);
      if (time < length) later(signal, 16, follow);
    };
    follow();
  }
}

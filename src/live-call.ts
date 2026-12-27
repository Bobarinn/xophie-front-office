import type { RemoteTrack, Room } from 'livekit-client';
import { later } from './call.ts';
import type { Appointment, FrontOffice } from './front-office.ts';
import { sampleCall } from './sample-call.ts';

type Update = { log?: string[]; card?: Appointment };

const patience = 40000; // the free agent sleeps, and can take a while to wake
const decision = 30000; // to answer the browser's question about the microphone
const fields = ['patient', 'reason', 'when', 'provider', 'status'] as const;

// What the agent says it did. Anything unexpected is left out.
export function readUpdate(text: string): Update {
  let from: { log?: unknown; card?: Record<string, unknown> } | null;
  try {
    from = JSON.parse(text);
  } catch {
    return {};
  }
  const log = Array.isArray(from?.log) ? from.log.filter((line) => typeof line === 'string') : [];
  const card: Appointment = {};
  for (const field of fields) {
    const value = from?.card?.[field];
    if (typeof value === 'string') card[field] = value;
  }
  return { log, card };
}

// How bright the lamp is for a moment of sound, from its samples.
export function loudness(samples: Float32Array) {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.min(1, Math.sqrt(sum / samples.length) * 5.5);
}

// A real conversation with Xophie. When one is not possible the visitor still
// gets the sample call, and the log says why.
export function liveCall(endpoint = '/api/ring') {
  return async (office: FrontOffice, signal: AbortSignal) => {
    const library = import('livekit-client');
    library.catch(() => {}); // reported below, where it is awaited
    let microphone: MediaStreamTrack | undefined,
      room: Room | undefined,
      sound: AudioContext | undefined,
      answered = false,
      over = false;

    function hangUp() {
      if (over) return;
      over = true;
      signal.removeEventListener('abort', hangUp);
      microphone?.stop();
      void room?.disconnect();
      void sound?.close();
    }
    signal.addEventListener('abort', hangUp, { once: true });

    function instead(why: string) {
      if (over) return;
      hangUp();
      office.pushLogEntry(why + ', so this is a sample call');
      sampleCall(office, signal);
    }
    function answer() {
      if (answered || over) return;
      answered = true;
      office.setPhase('live');
    }

    later(signal, decision, () => microphone || instead('No microphone'));
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      microphone = stream.getAudioTracks()[0];
    } catch {
      return instead('No microphone');
    }
    // Hung up, or out of time, while the browser was still asking.
    if (over) return microphone.stop();

    try {
      const [{ Room, RoomEvent, Track }, response] = await Promise.all([
        library,
        fetch(endpoint, { method: 'POST', signal }),
      ]);
      if (over) return;
      const { url, token, reason } = await response.json();
      if (over) return;
      if (!response.ok)
        return instead(
          reason === 'minutes' ? 'The free minutes are used up' : reason === 'busy' ? 'All lines are busy' : 'No answer',
        );

      room = new Room();
      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind !== Track.Kind.Audio) return;
        const speaker = track.attach();
        signal.addEventListener('abort', () => speaker.remove(), { once: true });
        sound ??= new AudioContext();
        follow(track, sound);
      });
      room.on(RoomEvent.DataReceived, (data, _from, _kind, topic) => {
        if (topic !== 'office' || over) return;
        const { log = [], card } = readUpdate(new TextDecoder().decode(data));
        answer();
        for (const line of log) office.pushLogEntry(line);
        if (card) office.setAppointment(card);
      });
      // Xophie's words arrive in step with the voice. A visitor's arrive whole,
      // again and again, as they are understood.
      const me = room.localParticipant;
      room.registerTextStreamHandler('lk.transcription', async (reader, { identity }) => {
        const who = identity === me.identity ? 'You' : 'Xophie';
        let text = '';
        try {
          for await (const part of reader) {
            text += part;
            if (over) return;
            answer();
            if (text.trim()) office.pushCaption(who, text);
          }
        } catch {
          // The call ended in the middle of a sentence. What was said stays.
        }
      });
      room.on(RoomEvent.Disconnected, () => {
        if (over) return;
        if (!answered) return instead('No answer');
        hangUp();
        office.setPhase('ended');
      });

      await room.connect(url, token);
      if (over) return;
      await room.localParticipant.publishTrack(microphone, { source: Track.Source.Microphone });
      later(signal, patience, () => answered || instead('No answer'));
    } catch (error) {
      if (over) return;
      console.error('The call could not be connected.', error);
      if (answered) office.setPhase('ended');
      else instead('No answer');
    }

    function follow(track: RemoteTrack, context: AudioContext) {
      const listener = context.createAnalyser();
      listener.fftSize = 1024;
      context.createMediaStreamSource(new MediaStream([track.mediaStreamTrack])).connect(listener);
      const samples = new Float32Array(listener.fftSize);
      const look = () => {
        if (over) return;
        listener.getFloatTimeDomainData(samples);
        office.setVoiceLevel(loudness(samples));
        later(signal, 16, look);
      };
      look();
    }
  };
}

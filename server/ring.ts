import { randomUUID } from 'node:crypto';
import { RoomConfiguration } from '@livekit/protocol';
import { neon } from '@neondatabase/serverless';
import { AccessToken, TrackSource } from 'livekit-server-sdk';

// Free minutes, matching front_office.py in xophie-agent. The agent has the
// last word. Checking here as well means a visitor hears the sample call at
// once, without waiting for a line that will not be answered.
const monthly = 45 * 60,
  daily = 15 * 60,
  lines = 3;

export type Usage = { month_seconds: number; day_seconds: number; in_progress: number };
export type Settings = Record<string, string | undefined>;

async function readUsage(settings: Settings): Promise<Usage> {
  if (!settings.OFFICE_USAGE_URL) throw Error('OFFICE_USAGE_URL is not set');
  const sql = neon(settings.OFFICE_USAGE_URL, { fetchOptions: { signal: AbortSignal.timeout(6000) } });
  const [usage] = await sql`select month_seconds, day_seconds, in_progress from office_public.usage`;
  return usage as Usage;
}

const reply = (status: number, body: object) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// Answers POST /api/ring with the pass for one new call. Visitors have no
// account, so the request chooses nothing: the room, the name and the agent
// are all decided here, and nobody can ask for a room that already exists.
export async function ring(request: Request, settings: Settings, usage = readUsage): Promise<Response> {
  if (request.method !== 'POST') return reply(405, { reason: 'Use POST' });
  const from = request.headers.get('origin');
  if (!from || !URL.canParse(from) || new URL(from).host !== request.headers.get('host'))
    return reply(403, { reason: 'Calls start from the office page' });

  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = settings;
  try {
    if (!url || !key || !secret) throw Error('LiveKit is not set up');
    const used = await usage(settings);
    if (used.month_seconds >= monthly || used.day_seconds >= daily) return reply(503, { reason: 'minutes' });
    if (used.in_progress >= lines) return reply(503, { reason: 'busy' });

    const room = 'front-office-' + randomUUID();
    const pass = new AccessToken(key, secret, { identity: 'visitor-' + randomUUID(), ttl: '2m' });
    pass.addGrant({
      room,
      roomJoin: true,
      canSubscribe: true,
      canPublish: true,
      canPublishSources: [TrackSource.MICROPHONE],
      canPublishData: false,
    });
    pass.roomConfig = new RoomConfiguration({
      emptyTimeout: 20,
      departureTimeout: 5,
      agents: [
        {
          agentName: settings.AGENT_NAME || 'inbound-dental-agent',
          metadata: JSON.stringify({ agent_id: 'front-office', source: 'web' }),
        },
      ],
    });
    return reply(200, { url, token: await pass.toJwt() });
  } catch (error) {
    console.error('A call could not be started.', error instanceof Error ? error.message : error);
    return reply(503, { reason: 'unavailable' });
  }
}

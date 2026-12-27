import { ring } from '../server/ring.js';

// The same handler as in development, as a Vercel function.
export const POST = (request: Request) => ring(request, process.env);

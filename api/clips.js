import { handle } from '../server/core.js';
export const maxDuration = 60;
export const POST = (request) => handle(request, process.env);

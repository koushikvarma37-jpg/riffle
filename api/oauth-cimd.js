import { handle } from '../server/core.js';
export const GET = (request) => handle(request, process.env);

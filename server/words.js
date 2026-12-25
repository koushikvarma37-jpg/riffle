// Requests nobody gets to make, on either engine. Checked in the app and on the server.
const REFUSED =
  /\b(nude|nudes|nudity|naked|undress\w*|strip(ping|s)? (her|him|them|off|naked)|topless|bottomless|porn\w*|nsfw|hentai|erotic\w*|sex(ual|ually|y)?|orgasm\w*|blowjob|masturbat\w*|genital\w*|lingerie)\b/i;
export const refused = (text) => REFUSED.test(text);
export const REFUSAL = 'Riffle does not make sexual or nude videos. Change the description and try again.';

/** AI 功能一覽：每一項都有自己的輸入檢查、呼叫方式、結果檢查。本機伺服器和 Cloudflare Worker 共用。 */
import { openaiNotes, validateNotesInput, validateSentences } from './notes.mjs';
import { openaiAsk, openaiWeave, validateAskInput, validateQuestion, validateWeaveInput, validateWoven } from './ask.mjs';

export const AI_ROUTES = {
  notes: { input: validateNotesInput, call: openaiNotes, output: (v, i) => { const s = validateSentences(v, i); return s && { sentences: s }; } },
  ask: { input: validateAskInput, call: openaiAsk, output: validateQuestion },
  weave: { input: validateWeaveInput, call: openaiWeave, output: validateWoven },
};

export const routeOf = (pathname) => { const k = pathname.startsWith('/api/') ? pathname.slice(5) : ''; return Object.hasOwn(AI_ROUTES, k) ? k : null; };

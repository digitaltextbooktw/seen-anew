/**
 * 跟本機伺服器的 AI 功能溝通。金鑰只在伺服器上；網頁只拿登入後的 CSRF token。
 * 沒有伺服器（直接開檔案或用一般靜態伺服器）時 enabled 為 false，網頁照原本方式運作。
 */
let csrf = null;
export const apiState = { enabled: false, signedIn: false, localTest: false };

async function request(path, { body, method = 'GET', signal } = {}) {
  const response = await fetch(`/api/${path}`, {
    method, credentials: 'same-origin', cache: 'no-store', signal: signal || AbortSignal.timeout(25000),
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'xiangshenme', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 || result.error === 'forbidden') { csrf = null; apiState.signedIn = false; }
    throw new Error(result.error || 'unavailable');
  }
  return result;
}

let checking = null;
export function refreshSession() {
  checking ||= request('session').then((data) => {
    apiState.enabled = data.enabled === true;
    apiState.localTest = data.localTest === true;
    apiState.signedIn = typeof data.csrf === 'string';
    csrf = apiState.signedIn ? data.csrf : null;
  }).catch(() => {
    apiState.enabled = false; apiState.signedIn = false; apiState.localTest = false; csrf = null;
  }).finally(() => { checking = null; });
  return checking;
}

export async function login(code) {
  const data = await request('session', { method: 'POST', body: { code } });
  csrf = data.csrf; apiState.signedIn = true;
}

export async function logout() {
  await request('session', { method: 'DELETE' });
  csrf = null; apiState.signedIn = false;
}

/** 發現步驟請 AI 出題：{ objects, facts, said } → { all: [問句], objects: [{ id, questions }] } */
export async function findQuestions(input) {
  const data = await request('find', { method: 'POST', body: input });
  if (!Array.isArray(data.all) || !Array.isArray(data.objects)) throw new Error('unavailable');
  return data;
}

/** 發現步驟修語音的字：{ asset, texts: [幾句話] } → [修好的幾句]，句數一樣 */
export async function fixSpoken(input) {
  const data = await request('fix', { method: 'POST', body: input });
  if (!Array.isArray(data.texts) || data.texts.length !== input.texts.length) throw new Error('unavailable');
  return data.texts;
}

/** 像什麼零件：{ asset, pose, object, text: '像汽車' } → { kind: 'parts' | 'nofit' | 'abstract', target, parts: [{ id, count, color, size }] } */
export async function likeParts(input) {
  const data = await request('likeness', { method: 'POST', body: input });
  if (!['parts', 'nofit', 'abstract'].includes(data.kind) || !Array.isArray(data.parts)) throw new Error('unavailable');
  return data;
}

/** 回答交給 AI 整理：{ asset, item: 'shape/color', text, fix } → [{ text, item }] */
export async function tidyNotes(input) {
  const data = await request('notes', { method: 'POST', body: input });
  if (!Array.isArray(data.sentences)) throw new Error('unavailable');
  return data.sentences;
}

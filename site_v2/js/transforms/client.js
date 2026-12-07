import { validateRecipe } from './rules.js';
let csrf = null;
export const apiState = { enabled: false, signedIn: false, localTest: false };
const messages = {
  unauthorized: '尚未登入', forbidden: '請重新登入',
  rate_limited: '請稍後重試', budget_exhausted: '額度已用完',
  unavailable: '變身失敗', invalid_input: '文字過長或格式錯誤',
  pending: '處理中', busy: '請稍後重試',
};
async function request(path, { body, method = 'GET', signal } = {}) {
  const response = await fetch(`/api/${path}`, {
    method, credentials: 'same-origin', cache: 'no-store', signal: signal || AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'xiangshenme', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 || result.error === 'forbidden') { csrf = null; apiState.signedIn = false; }
    throw new Error(messages[result.error] || messages.unavailable);
  }
  return result;
}
export async function refreshSession() {
  try {
    const data = await request('session');
    apiState.enabled = data.enabled === true;
    apiState.localTest = data.localTest === true;
    apiState.signedIn = typeof data.csrf === 'string';
    csrf = apiState.signedIn ? data.csrf : null;
  } catch { apiState.enabled = false; apiState.signedIn = false; apiState.localTest = false; csrf = null; }
}
export async function login(code) {
  const data = await request('session', { method: 'POST', body: { code } });
  csrf = data.csrf; apiState.signedIn = true;
}
export async function logout() {
  await request('session', { method: 'DELETE' });
  csrf = null; apiState.signedIn = false;
}
export async function generateRecipe(input, signal) {
  const data = await request('transform', { method: 'POST', body: input, signal });
  const recipe = validateRecipe(data.recipe, input.baseId);
  if (!recipe) throw new Error(messages.unavailable);
  return recipe;
}

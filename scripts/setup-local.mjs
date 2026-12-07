import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function setupLocal(root = process.cwd()) {
  const envPath = join(root, '.env');
  const privateDir = join(root, '.runtime');
  const classPath = join(privateDir, 'classroom-code.txt');
  // Never replace an existing key, session secret or classroom credential.
  if (existsSync(envPath) || existsSync(classPath)) return false;
  const code = randomBytes(24).toString('base64url');
  const secret = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(code).digest('hex');
  mkdirSync(privateDir, { recursive: true, mode: 0o700 });
  writeFileSync(envPath, [
    '# 只需在下一行貼上 OpenAI API key，儲存後執行 npm start。',
    'OPENAI_API_KEY=',
    '',
    '# 以下本機設定已準備好。請勿把這個檔案加入 Git 或分享。',
    'NODE_ENV=development', 'APP_ORIGIN=http://127.0.0.1:8080', 'PORT=8080',
    'ENABLE_AI=true', 'LOCAL_TEST_MODE=true', `SESSION_SECRET=${secret}`, `CLASSROOM_CODE_SHA256=${hash}`,
    'OPENAI_MODEL=gpt-5.4-mini-2026-03-17', 'AI_MONTHLY_BUDGET_TWD=700',
    '# 每次先預留 NT$1 額度；這不是每次實際收費。',
    'AI_MAX_CALL_TWD=1', 'STATE_DB=.runtime/transform.sqlite', '',
  ].join('\n'), { flag: 'wx', mode: 0o600 });
  writeFileSync(classPath, code + '\n', { flag: 'wx', mode: 0o600 });
  return true;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const created = setupLocal();
  console.log(created ? '已準備 .env；只需填入 OPENAI_API_KEY。班級存取碼在 .runtime/classroom-code.txt，沒有顯示或傳送任何密碼。' : '已有本機設定，保留原檔。請在 .env 填寫 OPENAI_API_KEY。');
}

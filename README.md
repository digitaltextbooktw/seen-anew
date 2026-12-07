# 像什麼：物件變身

Node.js 24.13 以上、25 以下；使用 Node 內建 HTTP、SQLite、測試工具，沒有新增 npm 執行依賴。

```powershell
npm start
npm test
```

本機網址為 `http://127.0.0.1:8080`。啟動指令不會自動開啟瀏覽器。`npm start` 自動讀取 `.env`。直接以靜態網站開啟 `site_v2` 時只有預製變身；理解自由文字需要使用這個後端。

## 已實作

- 學生寫下「像什麼／因為什麼」並送出，系統自動變身。純粹的常見詞使用預製配方；有補充描述就把完整文字送給 AI 判讀。加入班級後會自動接著處理剛送出的聯想。
- 學生畫面沒有配件選單。AI 可組合最多 12 個基本形狀（方塊、橢球、圓柱、圓錐、圓環），產生新特徵的位置、比例、旋轉與顏色；也能搭配既有的輪子等配件。原物件保留為主體，不再以十二種配件是否命中決定能否變身。幾何複雜度仍有上限，細節會簡化成 low-poly 造型。
- 介面維持原本黑白灰：只用既有聯想輸入送出，不加變身卡片、重複編輯表單或成功引導文字。僅處理中／失敗顯示簡短狀態。第一次進入想像／寫作時帶入配方；只有既有場景配方不同時顯示「更新場景」，保留原擺放位置。
- 配方隨作品存檔；人物拿起、放下物件時保留配方。未帶配方的舊作品沿用原模型。
- 車子移動與人物放進泳池沿用場景編輯操作，尚未加入駕駛或游泳動畫。

## 啟用 OpenAI（本機測試）

1. 到 [OpenAI API keys](https://platform.openai.com/api-keys) 建立並複製 API key。
2. 這個工作區的 `.env` 已準備好。若是新的 checkout，先執行 `npm run setup`；它會建立 `.env` 與 `.runtime/classroom-code.txt`，已有檔案不會被覆寫。
3. 開啟根目錄 `.env`，填入 `OPENAI_API_KEY=你的金鑰`。不需要改前端檔案，也不要把金鑰貼到對話或交給學生。舊 Gemini key 不會拿來呼叫 OpenAI。
4. 儲存後在專案終端執行 `npm start`；如果服務已在跑，先停止舊服務再啟動。自行開啟 `http://127.0.0.1:8080`。
5. 本機已設 `LOCAL_TEST_MODE=true`，開啟頁面就會自動建立工作階段，直接寫聯想並送出，完全不用輸入班級碼。

預設模型為 `gpt-5.4-mini-2026-03-17`，透過 OpenAI Responses API 回傳嚴格 JSON 配方；設定 `store: false`、`reasoning.effort: low` 及 3200 output token 上限。模型設定採相容性白名單。每次保守預留 NT$1、每月上限 NT$700，預留金額不是實際收費。[模型與價格](https://developers.openai.com/api/docs/models/gpt-5.4-mini)

本機免班級碼仍保留 Cookie、CSRF、限流與費用保護。自動登入只接受開發模式、loopback 網址與直接連線、同源 fetch 與指定請求標頭；拒絕 Forwarded／X-Forwarded-*／X-Real-IP 代理標頭。不要把測試服務透過 tunnel 或 port forwarding 對外公開。

正式部署要設 `LOCAL_TEST_MODE=false`，回到班級碼登入；`NODE_ENV=production` 若仍開著測試模式會拒絕啟動。班級碼位於 `.runtime/classroom-code.txt`。

若頁面仍顯示尚未開啟自動變身，請確認使用上面的 `8080` 網址，而非原來的靜態預覽伺服器，並在填寫金鑰後重啟服務。

以下為手動配置與部署時的參考；使用 `npm run setup` 的本機版本已自動準備工作階段秘密值與班級碼。

可在自己的終端產生隨機值：

```powershell
# 第一個值供 SESSION_SECRET 使用。
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
# 分別輸出交給老師的班級碼，以及放入 CLASSROOM_CODE_SHA256 的雜湊。
node -e "const c=require('node:crypto'); const code=c.randomBytes(24).toString('base64url'); console.log('班級碼:',code); console.log('雜湊:',c.createHash('sha256').update(code).digest('hex'))"
```

金鑰或班級碼不要貼入原始碼、工單、網址或公開日誌。切換 `SESSION_SECRET` 並重啟可撤銷所有舊登入；只更換班級碼不會撤銷已登入的 8 小時工作階段。

## 費用與部署邊界

- `AI_MONTHLY_BUDGET_TWD` 預設且最高為 NT$700；其餘 NT$300 留給網站服務，託管費需另行確認。
- `AI_MAX_CALL_TWD` 是管理者核對價格後設定的**保守單次費用上界**。應涵蓋完整 system prompt、schema、最多 120 字聯想及 240 字理由、3200 個輸出 token、供應商可能計入的推理 token、匯率及餘裕。它是費用預留值，不是供應商回報的實際帳單。
- 每次付費呼叫前用 SQLite `BEGIN IMMEDIATE` 原子預留；失敗、超時、斷線均不退回預留。達到上限就停止新呼叫；已快取及預製配方仍可使用。每月以臺北時間換月。預留上限對實際帳單的保障，取決於單次費用上界是否正確，價格或模型改動時必須重新核對。
- 同時最多 3 個不同付費任務；超出的請求立即回覆稍後再試，不建立無界排隊。同程序的相同任務共用結果；跨程序相同任務由資料庫防止重複付費，處理中回覆 `409 pending`。
- 每個工作階段每分鐘 10 次／每日 20 次變身請求；全班每日最多 300 次。這些請求限制包含快取讀取，用來限制濫用；每日視窗為 UTC 日界。每班同時最多 60 個登入工作階段。
- 第一版部署為**單一主機、單一服務與持久化本機磁碟**。保留 `.runtime/transform.sqlite` 及其 WAL 檔，重啟不可刪除、重建、回復過舊版本或改用臨時磁碟，否則額度紀錄會重置。多台主機／無狀態函式部署必須先改用共享交易資料庫及集中限流。
- 正式環境設 `NODE_ENV=production`、精確 HTTPS `APP_ORIGIN`、隨機 `SESSION_SECRET`；Node 只監聽 loopback，以同機 TLS 反向代理提供外部存取並保留原始 `Host`。代理應限制請求本文為 4 KB、連線數與逾時。應用程式不相信 `X-Forwarded-For`；同機代理後的來源限流會共用，適用這次一班規模。
- 設定服務帳號、`.env` 與 SQLite 檔案 ACL，僅允許執行服務的帳號讀寫；保護主機及備份。反向代理日誌不要記錄 request body、Cookie 或認證標頭。

## API 安全與介面

只提供同源 API，不開放 CORS。對寫入要求精確 Origin、`X-Requested-With: xiangshenme`，登入後另要求 session 綁定的 `X-CSRF-Token`。

| 路由 | 用途 | 限制 |
| --- | --- | --- |
| `GET /api/session` | 取得啟用狀態與 CSRF token；限定本機測試可自動建立 session | `Cache-Control: no-store` |
| `POST /api/session` | `{ "code": "班級碼" }` | 登入限流、session 輪替；Cookie 為 HttpOnly、SameSite=Strict，正式環境加 Secure 與 `__Host-` 前綴 |
| `DELETE /api/session` | 登出並撤銷 session | Cookie＋CSRF |
| `POST /api/transform` | `{ "baseId": "sponge", "like": "…", "because": "…" }` | Cookie＋CSRF、白名單驗證、請求長度／速率／並行／預算限制 |

預製變身沿用 `{ version: 1, baseId, parts }`。AI 新配方為 `{ version: 2, baseId, parts, primitives }`，每個 primitive 僅包含 `shape, anchor, position, size, rotation, color`。外層仍為 `{ recipe, source: "preset|ai|cache|shared" }`；舊作品相容。錯誤只回傳固定代碼，不含學生文字、供應商回覆、金鑰或堆疊。

- 前後端共用嚴格驗證器；拒絕額外欄位、重複零件、不適用或衝突的零件。伺服器再次驗證 AI 回傳，即使模型忽略提示也無法提供可執行內容。
- 自訂形狀只接受五種內建幾何與固定細分數；位置限制 ±1.5 個原物件最長邊、尺寸 0.02～1.5、旋轉 ±180 度，所有數值必須有限。顏色只收六位十六進位，渲染時限為 216 色的共用材質。拒絕額外欄位、任意頂點、網址、材質程式與程式碼。表面特徵會保持可見，避免完全埋入主體。
- 上游固定為 OpenAI Responses HTTPS API，不接受客戶端指定模型或目的地，拒絕重新導向；30 秒逾時、32 KB 回應上限、3200 輸出 token，不自動重試付費請求。
- 持久化內容只有配方、以 HMAC 計算的查詢鍵、session 雜湊、限流計數與預留額度。不持久化學生原文；AI 路徑仍會把這一次聯想、理由及素材 ID 傳給供應商，不傳整篇作品或其他學生資料。資料使用與保留條款需在啟用供應商帳戶時確認。
- 成功配方快取最多 5,000 筆、保留 30 日；空配方僅保留 60 秒，避免無限重試花費，也不會長期卡住。session 8 小時過期。快取包含模型、提示及配方版本與完整限定描述，避免不同數量／理由被錯誤合併。
- 靜態伺服器只公開 `site_v2`，檢查副檔名、實際路徑與符號連結邊界；設定 CSP、禁止嵌入、nosniff、同源資源限制與正式環境 HSTS。

## 驗證與限制

`npm test` 包含真實本機 HTTP 測試（供應商使用替身，不花 API 費用）、30 人相同／不同請求、認證與 CSRF、Host／Origin、格式與大小限制、偽造代理標頭、登出與過期、快取與持久化費用，以及模型幾何與作品快照測試。

`node scripts/preview-transforms.mjs` 匯出四組變身的離線幾何到 `.runtime/transform-preview.json`，可用既有離線渲染工具檢查。此檢查不代表真實瀏覽器 UI、WebGL 或平板效能測試。

更新原素材模型後執行 `node scripts/export-asset-shapes.mjs`，重新匯出給 AI 的物件名稱與比例。`node --env-file=.env scripts/check-transform.mjs --creative` 會透過正式額度控管呼叫三組真實創意測試，將已驗證配方存為 `.runtime/creative-recipes.json`；再用 `node scripts/preview-transforms.mjs --creative` 匯出離線幾何。

已使用本機設定透過 OpenAI 實測「背著花園的鯨魚」「噴出彩虹的火山」「太空水母」，三組皆回傳通過驗證的自訂形狀，並檢查離線模型預覽。35 項自動測試通過；實際課堂裝置與瀏覽器互動仍待驗證。沒有公開部署，也沒有操作瀏覽器或電腦介面。

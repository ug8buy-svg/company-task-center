# HANDOFF.md — 公司任務中心｜從 Windows 搬到 Mac 交接文件

> 這份文件寫給「接手這台專案的全新 Claude Code」。目標是讓你不用問劉姐任何口頭說明，就能在 Mac 上把這個專案接起來繼續開發。
> 產生日期：2026-12-03（Windows 環境，搬機前最後一次確認狀態）。
> 標記「待確認」的地方表示我沒有管道在 Windows 上實測 Mac 行為，到 Mac 之後請實際跑一次確認。

---

## 1. 專案目的、使用者、進度、待辦

**專案是什麼**：公司任務中心是一個內部任務管理系統，服務對象是一家同時經營旅行社、寵物用品、民宿三條業務線的公司，業務以遠端為主，只有在展覽期間才會實體集合，所以需要一個集中管理任務、展覽排期、清點表、會議記錄、人力與帳務的工具。

**使用者/角色**：目前是用兩層 PIN 碼做權限區隔，不是帳號登入制：
- 整站 PIN（`SitePinGate`，對應 `VITE_SITE_PIN`）：進整個網站都要先輸入。
- 頁面 PIN（`PinGate`，對應 `VITE_PIN_CODE`）：老闆專屬頁面（待辦、備註、專案進度、展覽管理、帳務）進去前再多一層。
- 其他頁面（清點表、會議記錄、員工待辦、人力安排、週工作看板）通過整站 PIN 就能看，給現場員工用。

**客戶/使用者**：劉姐（專案管理者，非工程師，用白話溝通）是主要使用者與需求提出者。

**目前進度**：所有已規劃的功能都已完成並上線（Vercel 自動部署），共 19 個開發階段，最新一筆 commit 是 `66c96cf`（新增展覽公司「展源」）。完整階段清單見下方「重要決策與踩過的坑」整理，也可直接看專案根目錄 `CLAUDE.md` 的進度表（已更新到最新狀態；`AGENTS.md` 的進度表是舊版，不要參考它的進度欄）。

**待辦清單**：**目前沒有排定中的下一階段**。截至搬機當下，劉姐沒有提出新的待開發功能。如果劉姐之後有新需求，請照 `CLAUDE.md` 的溝通原則進行（見下一節）。

---

## 2. 重要決策與踩過的坑（整合 CLAUDE.md、AGENTS.md、Claude 記憶）

### 2.1 溝通原則（來自 `CLAUDE.md`，務必遵守）
- 劉姐是專案管理者不是工程師，技術內容要用白話解釋。
- 改完程式要講清楚改了什麼，不要只丟 diff。
- 修改重要檔案前要提醒先 `git commit`。
- 有多種做法時，列 1-2 個選項讓劉姐選，不要自己悶頭決定。
- 需求不確定時要直接問，不要自己猜。
- 改一個東西不要順便改其他地方（不要趁機夾帶額外修改）。

### 2.2 Supabase 操作偏好（來自 `CLAUDE.md`）
- CLI 已登入並 link 過：`npx supabase login` → link 到 `company-task-center`。
- 查資料/改資料都用終端機跑 `npx supabase db query --linked --read-only "<SQL>"`（讀取）或加 `--yes`（寫入，需要 agent 模式同意）。**不要**叫劉姐去網頁版 SQL Editor 貼 SQL。
- 查資料表結構、驗證結果也用同樣方式，不用截圖網頁。

### 2.3 重要禁忌（來自 `CLAUDE.md` / `AGENTS.md`，兩份文件一致）
- 絕對不要 `DROP TABLE`（任何資料表都不行）。
- 不要動 `.env` 檔案（檔案本身，不是說不能讀取裡面的變數名稱）。
- 不要把 `service_role key` 寫進前端程式碼（前端只能用 anon/publishable key）。
- 不要在未確認的情況下修改已完成階段的資料表結構。

### 2.4 `AGENTS.md` 與 `CLAUDE.md` 有衝突，以 `CLAUDE.md` 為準
`AGENTS.md`（給 Codex 用的對應規則檔）目前內容是**舊版**，進度表還停在「階段 02：LINE 登入系統｜待開始」，跟實際狀況（LINE 登入後來改成 PIN 碼保護，且 19 個階段都已完成）不符。這份 `AGENTS.md` 從來沒有被 git 追蹤過（見第 9 節），很可能是劉姐或之前的 Codex session 在本機建立但忘了同步更新。**兩份文件衝突時，一律以 `CLAUDE.md`、`git log`、資料庫實際狀況為準**，不要把 `AGENTS.md` 的舊進度表當真。

### 2.5 資料庫結構的真相：`schema.sql` 嚴重過時，不能當參考
`schema.sql` 只記錄了專案剛起步時建立的 11 張表（`users`、`boss_todos`、`boss_notes`、`projects`、`milestones`、`exhibitions`、`checklists`、`checklist_items`、`meetings`、`meeting_entries`、`notification_settings`）。

**但實際 Supabase 資料庫裡還有更多表，是後續開發階段直接用 SQL 建在線上、從來沒有回寫進 `schema.sql` 或任何 migration 檔的**，目前已知至少包含：
- 帳務相關（劉姐旅展帳務功能）：`accounting_records` 及其明細/支出相關表、`accounting_photos`（位置圖照片，`record_id` 關聯 `accounting_records`，含 `url`、`sort_order`）。
- 人力安排相關：人力指派相關表、`hotel_bookings`（訂房記錄：`hotel_name`、`contact`、`price`、`room_members text[]`、`photo_url`、關聯 `exhibitions.id`）。

**這不是「可能有小落差」，是結構性落後**，`supabase/` 資料夾裡也沒有 `migrations/` 紀錄。**資料庫唯一的真相來源是 Supabase 線上實際的表**，到 Mac 之後第一件事應該是用 `npx supabase db query --linked --read-only` 查一次目前所有表的實際結構，不要照 `schema.sql` 寫的去理解現狀。（詳細建議動作見第 10 節驗收清單。）

#### 2.5.1 線上實際表格結構（2026-12-03 在 Mac 上用 `npx supabase db query --linked --read-only` 查詢 `information_schema.columns` 取得）

線上共 **20 張表**，全部都已開啟 RLS（`rowsecurity = true`）。比 `schema.sql` 多出 9 張（標 ★）：

| 表 | 欄位 |
|---|---|
| ★ `accounting_daily` | id uuid, record_id uuid, day_index integer, date date, cash_count integer, card_count integer, created_at timestamptz |
| ★ `accounting_expenses` | id uuid, record_id uuid, category text, note text, amount integer, sort_order integer, created_at timestamptz |
| ★ `accounting_photos` | id uuid, record_id uuid, url text, sort_order integer, created_at timestamptz |
| ★ `accounting_records` | id uuid, year integer, title text, start_date date, cash_left integer, is_settled boolean, settled_at timestamptz, created_at timestamptz, floor_plan_url text, kind text（travel/pet）, company text（展覽公司，年度統計用） |
| `boss_notes` | id uuid, content text, created_at timestamptz |
| `boss_todos` | id uuid, content text, is_done boolean, done_at timestamptz, created_at timestamptz |
| `checklist_items` | id uuid, checklist_id uuid, content text, is_done boolean, done_at timestamptz, sort_order integer, created_at timestamptz |
| `checklists` | id uuid, exhibition_id uuid, title text, is_archived boolean, created_at timestamptz |
| `exhibitions` | id uuid, name text, event_date date, notify_days_before integer, created_at timestamptz, end_date date, category text, company text, location text |
| ★ `hotel_bookings` | id uuid, exhibition_id uuid, hotel_name text, contact text, price integer, room_members text[], photo_url text, sort_order integer, created_at timestamptz |
| `meeting_entries` | id uuid, meeting_id uuid, content text, created_by uuid, created_by_name text, created_at timestamptz |
| `meetings` | id uuid, title text, meeting_date date, created_at timestamptz |
| `milestones` | id uuid, project_id uuid, content text, is_done boolean, done_at timestamptz, sort_order integer, created_at timestamptz |
| `notification_settings` | id uuid, user_id uuid, line_user_id text, notify_enabled boolean, created_at timestamptz |
| `projects` | id uuid, name text, status text, latest_update text, next_deadline date, created_at timestamptz, sort_order integer |
| ★ `staff_assignments` | id uuid, exhibition_id uuid, name text, note text, sort_order integer, created_at timestamptz, role text |
| ★ `staff_todos` | id uuid, content text, is_done boolean, done_at timestamptz, created_at timestamptz |
| `users` | id uuid, email text, role text, name text, line_id text, avatar_url text, created_at timestamptz |
| ★ `weekly_plans` | id uuid, week_start date, week_end date, created_at timestamptz |
| ★ `weekly_tasks` | id uuid, plan_id uuid, assignee text, content text, is_done boolean, is_pending_confirm boolean, done_at timestamptz, created_at timestamptz |

注意：原本 11 張表也有欄位是後來才加的（例如 `exhibitions` 的 `end_date`、`category`、`company`、`location`，`projects` 的 `sort_order`），所以連舊表都不要照 `schema.sql` 理解。這份清單只是查詢當下的快照，之後如果改過結構，請以重新查詢的結果為準。

同樣道理，Supabase **Storage buckets**（`accounting-photos`、`hotel-photos`，都是 public、8MB 上限、只允許 jpeg/png/webp）跟它們的 RLS 政策也是直接用 SQL 建在線上的，程式碼裡完全看不到，一樣要去 Supabase 查才知道。

### 2.6 LINE 通知功能：排程設定在 Supabase 後台，不在程式碼裡
`supabase/functions/` 底下有三個 Edge Function：
- `check-and-notify`：排程執行，檢查快到期的展覽，決定要不要發通知（程式裡寫死早上 UTC 1 點、晚上 UTC 12 點兩個時段的邏輯判斷，但「什麼時候真正被觸發」是 Supabase 後台的 Cron Job 設定，**不在這個檔案裡**）。
- `line-webhook`：接收 LINE 平台的 webhook。
- `send-line-notification`：實際呼叫 LINE API 發訊息。

這三個函式用到的密鑰（`LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`SUPABASE_SERVICE_ROLE_KEY`）是設定在 **Supabase 後台的 Edge Function Secrets**，不在這台電腦的 `.env` 裡，所以**搬機器完全不受影響**，這些密鑰留在 Supabase 伺服器上。但要提醒自己：**排程是否還存在、有沒有被誤關**這件事，光看程式碼看不出來，要去 Supabase 後台的 Cron Jobs 設定確認。

#### 2.6.1 ⚠️ LINE 自動通知排程目前是「刻意停用」狀態（2026-12-03 在 Mac 上查證）
- **排程於 2026/07/09 後由使用者刻意停用，不是故障，未經使用者要求不要恢復。**
- 查證方式：`cron.job` 目前是 0 筆；`cron.job_run_details` 有 86 筆歷史紀錄，全部成功，最後一次是 `2026-07-09 01:00 UTC`。
- 停用前實際有兩個排程：jobid 1 在 UTC 01:00（台灣 09:00），jobid 3 在 UTC 09:00（**台灣 17:00**，不是原本規劃的 20:00）。
- 三個 Edge Function 仍然是 ACTIVE（已部署），只是沒有排程去觸發它們。
- 劉姐明確表示**不要恢復，也不需要準備恢復方案**。除非劉姐主動要求，否則不要重建 `cron.schedule`。

**已知問題（重新啟用時要一起修）**：`check-and-notify/index.ts` 用 `isMorning = utcHour < 12` 判斷早上或晚上。停用前「晚上」那個排程設在 UTC 09:00（台灣 17:00），因為 9 < 12，程式會把它當成早上，所以**晚上的通知邏輯永遠不會被觸發**。以後如果劉姐要重新啟用排程，必須把排程時間和程式裡的判斷一起對齊（例如晚上排程改回 UTC 12:00，或改判斷條件），不能只重建排程。

### 2.7 其他開發中踩過的坑（供日後排查問題參考）
- **Supabase 免費方案會自動 pause**：長時間沒人用，專案會自動休眠，徵狀是網站出現「儲存失敗」、「操作失敗」，用 `nslookup <project-ref>.supabase.co` 會查不到網域（DNS 解析失敗），但一般上網（例如查 google.com）正常。解法是到 Supabase 後台手動「Restore project」，不是程式碼問題。
- **手機 `<input type="file" capture="environment">` 會鎖死只能拍照**，拿掉 `capture` 屬性才會恢復手機原生「拍照或選相簿」的選單。目前 `Accounting.jsx`、`Staffing.jsx` 的照片上傳欄位都已經是沒有 `capture` 屬性的版本。
- **Supabase CLI 用 Chinese 文字 + 多行 heredoc 容易出現 JSON/字串解析錯誤**，遇到這種情況改成一次只跑一個 SQL 語句，或把 JSON payload 先寫成暫存檔再用 `curl --data-binary @file` 送出，比塞在單行指令裡穩定。
- **這台 Windows 機器上，`git push` 曾被一個叫「Claude Code auto mode classifier」的風險分類器誤判成危險操作擋下來過**，重試過後就正常了。這是這個 Windows 環境/session 權限模式的現象，跟專案本身無關，供日後參考（Mac 上用一般互動模式應該不會遇到，因為互動模式是跳出 y/n 讓人確認，不是自動分類器）。

---

## 3. 技術與依賴

- **執行環境**：Node.js（Windows 上目前是 `v20.20.2`，npm `10.8.2`）。`package.json` 沒有寫 `engines` 限制版本，但建議 Mac 上也裝 Node 20.x LTS 以求一致。**待確認**：Mac 上實測是否有版本相容問題。
- **框架**：React 19 + Vite 6（SPA），`react-router-dom` 7。
- **後端**：Supabase（Postgres + PostgREST + Storage + Edge Functions），沒有自架後端伺服器。
- **主要套件**（見 `package.json`）：
  - `@supabase/supabase-js`
  - `@dnd-kit/core` / `@dnd-kit/sortable` / `@dnd-kit/utilities`（卡片拖曳排序用，階段 12）
  - `react`、`react-dom`、`react-router-dom`
  - devDependencies：`vite`、`@vitejs/plugin-react`、`@types/react`、`@types/react-dom`、`sharp`
- **`sharp` 是孤兒依賴**：程式碼裡（`src/`、`vite.config.js`）完全沒有引用它，目前看不出用途。不影響搬機，`npm install` 會自動抓 Mac 對應的原生二進位檔，不用特別處理，只是提醒一下不要困惑。
- **全域 CLI 工具**：
  - `supabase` CLI（透過 `npx supabase ...` 使用，不需要全域安裝，但要重新 `login`/`link`，見第 4、5 節）。
  - `vercel` CLI（透過 `npx vercel ...` 或全域安裝皆可，用於 `vercel link`，見第 4、5 節）。
  - `git`。
- **不需要**：沒有用到 ffmpeg、Python、或其他系統層級程式。這是一個純 Node.js 前端專案 + Supabase 雲端後端。
- **瀏覽器需求**：純瀏覽器開發測試即可（PWA + Service Worker），沒有需要特定瀏覽器插件。

---

## 4. 如何在 Mac 從零啟動

1. **取得程式碼**：用 `git clone https://github.com/ug8buy-svg/company-task-center.git` clone 下來（或直接把整個資料夾複製過去也可以，兩種方式都行，但 clone 比較乾淨）。
   - ⚠️ **注意**：`AGENTS.md` 這個檔案目前**沒有被 git 追蹤**（從未 commit），如果用 `git clone` 的方式搬，這個檔案不會跟著過去，要另外手動複製（或考慮搬完後把它加進 git，但這個決定要先問劉姐，不要自己做）。
2. **安裝依賴**：在專案根目錄跑 `npm install`。
3. **放 `.env`**：在根目錄建立 `.env` 檔案（不會在 git 裡，要手動建立），內容見第 6 節的變數清單，實際值要向劉姐要（或從 Windows 上原來的 `.env` 複製過去，**不要把值寫進任何會進 git 的檔案**）。
4. **Supabase CLI 登入與 link**：
   ```bash
   npx supabase login
   npx supabase link --project-ref qvmhcglheoeudxzqrlyv
   ```
   登入時會跳出瀏覽器做 OAuth 授權，用劉姐/公司的 Supabase 帳號登入。link 完成後，`npx supabase db query --linked --read-only "<SQL>"` 就能直接對線上資料庫查詢（這是這個專案慣用的操作方式，見第 2.2 節）。
5. **Vercel CLI link**：`.vercel/` 資料夾不會搬過去（已在 `.gitignore`），要重新做：
   ```bash
   npx vercel link
   ```
   執行時選擇既有專案 `company-task-center`（Project ID 可在 Vercel 後台「Settings → General」查到，不是機密資訊，但這裡不列出以免跟機密資訊混淆，有疑問可直接在 Vercel 後台核對專案名稱）。
6. **本機啟動開發伺服器**：`npm run dev`（Vite，預設帶 `--host`，可用手機連區域網路測試響應式排版與 PWA 行為）。
7. **Build 測試**：`npm run build` 確認能正常打包（本專案部署靠 Vercel 自動 build，本機 build 主要是用來驗證沒有語法/依賴問題）。
8. **部署**：正常流程是 `git push` 到 `main` 分支，Vercel 會自動偵測並部署，**不需要手動跑 `vercel deploy`**。只有在需要重新 link 專案設定時才會用到 `vercel` CLI。

---

## 5. 外部服務與帳號清單

| 服務 | 用途 | 專案/組織名稱 | 連結方式 |
|---|---|---|---|
| **Supabase** | 資料庫（Postgres）、Storage（照片）、Edge Functions（LINE 通知） | `company-task-center`，Tokyo region，project ref `qvmhcglheoeudxzqrlyv` | `npx supabase login` + `npx supabase link --project-ref qvmhcglheoeudxzqrlyv`（見第 4 節）。後台網址：`https://qvmhcglheoeudxzqrlyv.supabase.co`（也是 Project URL） |
| **Vercel** | 前端自動部署（CI/CD，push 到 `main` 就自動上線） | `company-task-center`（Project ID / Org ID 見本機 `.vercel/project.json`，該檔不會跟著搬，需重新 link） | `npx vercel link`（見第 4 節），選既有專案 |
| **GitHub** | 原始碼版本控制 | repo：`ug8buy-svg/company-task-center` | `git remote -v` 已設定好 `origin`；Mac 上 clone 時需要有這個 repo 的存取權限（SSH key 或 GitHub CLI 登入，視劉姐 GitHub 帳號設定，**待確認**要用哪種驗證方式） |
| **LINE Messaging API** | 展覽到期通知推播 | 對應的 LINE 官方帳號/Channel（**待確認**：具體 Channel 名稱、管理後台帳號，密鑰已存在 Supabase Edge Function Secrets，不需要在 Mac 上重新設定，但如果要「看」或「改」通知文字/邏輯以外的 LINE 官方帳號設定，需要知道登入哪個 LINE Developers 帳號） |

---

## 6. 環境變數清單

**根目錄 `.env`**（不在 git 裡，`.gitignore` 已排除，需手動在 Mac 上建立）：

| 變數名稱 | 用途 | 值從哪裡取得 |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase 專案的 API URL | Supabase 後台「Settings → API」，或從 Windows 原 `.env` 複製 |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon/publishable key，前端用來存取資料庫（走 RLS，安全） | 同上 |
| `VITE_PIN_CODE` | 老闆專屬頁面的 PIN 碼（待辦、備註、專案進度、展覽管理、帳務） | 問劉姐，或從 Windows 原 `.env` 複製 |
| `VITE_SITE_PIN` | 整站入口的 PIN 碼（階段 16） | 同上 |

**不在 `.env`、設定在 Supabase 後台的 Edge Function Secrets**（搬機不受影響，列出來只是讓你知道這些東西存在，不用在 Mac 上重新設定）：
- `LINE_CHANNEL_SECRET`
- `LINE_CHANNEL_ACCESS_TOKEN`
- `SUPABASE_SERVICE_ROLE_KEY`（**絕對不能**出現在前端程式碼或 `.env` 裡，這是 Edge Function 專用的伺服器端金鑰）

**不能進 git 的檔案**：`.env`、`.env.local`、`supabase/.temp/`、`node_modules/`、`dist/`、`.vercel/`（都已經在 `.gitignore` 裡設定好）。

---

## 7. 檔案清單（Manifest）

### 必搬（有價值、無法重建的內容）
| 項目 | 大小 | 理由 |
|---|---|---|
| `src/` | 265K | 所有前端原始碼 |
| `public/`（除 build 產物外） | 537K | PWA icon、manifest.json、sw.js，靜態資源 |
| `index.html` | 1K | 入口 HTML |
| `supabase/functions/` | 少量 | 三個 Edge Function 原始碼（LINE 通知邏輯） |
| `schema.sql` | 8K | 雖然已過時（見 2.5 節），但仍是最初資料庫設計的歷史紀錄，保留 |
| `CLAUDE.md` | 4K | 專案規則與進度，Claude Code 會自動讀取 |
| `AGENTS.md` | 4K | 對應 Codex 的規則檔（內容舊，見 2.4 節，但保留供參考/日後更新） |
| `公司任務中心_專案規劃書.md` | 8K | 原始規劃書，`CLAUDE.md`/`AGENTS.md` 提到的「規劃書第七章」就是這份，**沒搬過去會讓那些引用斷鏈** |
| `prompt/` | 128K | 過去每一次功能需求的原始記錄，是重要的開發歷史，不是暫存檔 |
| `package.json` | 1K | 依賴清單與 scripts |
| `package-lock.json` | 88K | 鎖定依賴版本，確保 Mac 上 `npm install` 裝出同一套版本 |
| `vite.config.js` | <1K | 建置設定 |
| `vercel.json` | 1K | 部署設定（rewrites、安全性 headers） |
| `.gitignore` | <1K | 版控排除規則 |
| `HANDOFF.md`（本文件） | — | 交接說明 |

> 以上都已經在 git 裡追蹤（`AGENTS.md` 除外，見下方警示），用 `git clone` 就會自動帶過去。

### 到 Mac 重建（可刪，不用搬）
| 項目 | 大小 | 理由 |
|---|---|---|
| `node_modules/` | 87M | `npm install` 重新產生，且裡面 `sharp` 等套件含平台原生二進位檔，Windows 版在 Mac 上本來就不能用，不能直接搬 |
| `dist/` | 1.1M | `npm run build` 產物，隨時可重建 |
| `.vercel/` | 少量 | 重新 `vercel link` 即可（第 4、5 節） |
| `supabase/.temp/` | 少量 | CLI 暫存檔，重新 `supabase link` 會自動產生 |
| `.git/`（如果用複製整個資料夾而非 clone） | 1.6M | 建議改用 `git clone` 從 GitHub 重新取得，比複製 `.git` 資料夾乾淨 |

### 不搬
| 項目 | 理由 |
|---|---|
| `.env` | 含機密值，走「手動在 Mac 上重新建立」流程（第 4、6 節），不直接複製貼上到任何會進 git 的地方 |

### ⚠️ 特別警示：`AGENTS.md` 未被 git 追蹤
`git status` 顯示 `AGENTS.md` 是 untracked 檔案，從未 commit 過。如果搬機方式是 `git clone`，**這個檔案不會自動跟過去**，必須手動從 Windows 複製這一個檔案過去（或者搬完之後決定要不要把它加進版控，這個決定建議先問劉姐）。

---

## 8. Windows 專屬內容清單

**檢查結果：本專案沒有任何 Windows 專屬內容。**

具體檢查項目與結果：
- `.bat` / `.ps1` / `.vbs` / `.cmd` 檔案：全專案搜尋（排除 `node_modules`）**沒有找到任何一個**。
- 寫死的 `D:\` 或 `C:\Users\...` 路徑：對 `src/`、`public/`、所有 `.md`、`.json` 檔案搜尋，**沒有找到**。
- Windows 專用指令：所有操作都是透過 `npm`、`npx`、`git` 這類跨平台指令，沒有呼叫任何 Windows 專屬程式（例如 PowerShell cmdlet、`.exe` 工具）。

這是一個單純的 Node.js 前端專案 + 雲端後端（Supabase/Vercel），本質上就是跨平台的，不需要為 Windows → Mac 寫任何功能等價轉換腳本。

**`mac/` 資料夾的用途**：既然沒有既有 Windows 腳本要轉換，這個資料夾放的是一個**方便上手的輔助腳本**（非必須，純粹省事），內容見下方第 8.1 節。

### 8.1 `mac/` 資料夾內容

- `mac/README.md`：說明這個資料夾的由來（見上方）。
- `mac/setup.sh`：一個 bash 腳本，自動化第 4 節「從零啟動」裡可以自動化的部分（檢查 Node 版本、`npm install`、提示還需要手動做的事：放 `.env`、`supabase login`/`link`、`vercel link`）。

**更新（2026-12-03，Mac 實測）**：第一次在 Mac 上跑時，第 21 行的 `$NODE_VERSION（` 出錯。macOS 內建的 bash 3.2 會把全形括號當成變數名稱的一部分，出現 `unbound variable`。已改成 `${NODE_VERSION}`，重跑後整份腳本都能正常跑完。

**⚠️（原始說明）這個腳本只用 `bash -n` 做過語法檢查（沒有語法錯誤），尚未在真正的 Mac 環境上實測過。** 到 Mac 之後第一次執行時，請先讀過內容確認沒問題，並留意：
- 腳本假設你用的是 `bash`（macOS 內建的 `zsh` 預設環境下也能用 `bash mac/setup.sh` 執行，不影響）。
- 腳本不會自動幫你跑 `npx supabase login` / `npx vercel link`（這兩個指令需要互動式瀏覽器授權，腳本只會印出提醒，不會自動執行）。

---

## 9. Git 狀態

- **Branch**：`main`
- **Remote**：`origin` → `https://github.com/ug8buy-svg/company-task-center.git`
- **目前狀態**：`main` 與 `origin/main` 完全同步，**沒有未 push 的 commit**。
- **未 commit 的內容**：只有 `AGENTS.md` 一個 untracked 檔案（見第 7 節警示），沒有其他未 commit 的修改。
- **最新 5 筆 commit**：
  ```
  66c96cf 新增：展覽公司下拉選單加入「展源」
  cff5095 新增：訂房記錄支援編輯功能，不再只能刪除重建
  15262ac 修正位置圖手機只能拍照無法選相簿，並改為最多3張；人力安排新增住宿訂房記錄與年度費用總覽
  598abe4 新增：劉姐旅展帳務支援位置圖上傳，記錄業績時可附上攤位平面圖
  44154bb 優化：人力安排展覽依年份分組顯示，避免跨年份日期混淆
  ```

**結論：目前沒有任何需要特別處理的未儲存/未推送內容**，可以直接用 `git clone` 乾淨地搬到 Mac（記得另外手動複製 `AGENTS.md`）。

---

## 10. 驗收清單（搬完 Mac 後怎麼確認跟 Windows 行為一致）

1. **啟動與基本瀏覽**
   - [ ] `npm run dev` 能正常啟動，瀏覽器開 `http://localhost:5173`（或 CLI 顯示的網址）看到整站 PIN 輸入畫面。
   - [ ] 輸入 `VITE_SITE_PIN` 後能進首頁，首頁日曆正常顯示展覽色塊（旅遊展紅色、寵物展橘色）。
   - [ ] 輸入 `VITE_PIN_CODE` 能進老闆專屬頁面（待辦、備註、專案進度、展覽管理、帳務）。

2. **資料庫連線**
   - [ ] `npx supabase link --project-ref qvmhcglheoeudxzqrlyv` 成功。
   - [ ] `npx supabase db query --linked --read-only "select table_name from information_schema.tables where table_schema='public';"` 能跑出完整表清單，**跟 `schema.sql` 的 11 張表比對，確認哪些是新增的（應該至少有帳務、人力、訂房、照片相關的表，見 2.5 節）**，把這份最新清單記下來（建議之後找機會補回 `schema.sql` 或建立正式 migration，但這個決定要先跟劉姐確認，不要自己動手改資料庫結構）。

3. **功能逐項測試（對照已完成的 19 個階段）**
   - [ ] 劉姐旅展帳務：新增一筆帳務紀錄，確認現金/刷卡小計正確顯示，上傳位置圖（手機測試能不能選相簿而不是只能拍照，最多 3 張）。
   - [ ] 人力安排：新增人員指派、新增一筆飯店訂房記錄（含上傳截圖），確認可以編輯、確認年度訂房費用總覽卡片數字正確。
   - [ ] 展覽管理：新增一筆展覽，確認下拉選單有「展源」選項，確認撞期警示功能正常。
   - [ ] 週工作看板、會議記錄、清點表：基本 CRUD 操作正常。
   - [ ] PWA：手機瀏覽器加到主畫面，確認 Service Worker 註冊成功，故意改一行文字重新部署後，確認會跳出「系統有新版本，是否立即更新？」提示。

4. **部署流程**
   - [ ] 做一個無害的小改動（例如調整一行文字），`git commit` + `git push`，確認 Vercel 自動觸發部署且成功。
   - [ ] 確認 `npx vercel link` 連到的是同一個 Vercel 專案（`company-task-center`），不是不小心建立了新專案。

5. **LINE 通知（如果要驗證這部分，需要耐心等排程時間到，或手動呼叫 Edge Function 測試）**
   - [ ] 確認 Supabase 後台「Edge Functions」裡三個函式（`check-and-notify`、`line-webhook`、`send-line-notification`）狀態是「已部署」。
   - [x] ~~確認 `check-and-notify` 的排程還存在~~ → 已查證：排程於 2026/07/09 後由使用者刻意停用，不是故障，未經使用者要求不要恢復（見 2.6.1）。這一項不需要再驗收。

---

## 附錄：已知風險（到 Mac 後最可能卡住的地方）

1. **`schema.sql` 過時**（2.5 節）— 如果新的 Claude 或劉姐依賴這份檔案理解資料庫結構，會做出錯誤判斷。**最高優先權建議**：到 Mac 後第一次操作資料庫前，先照第 10 節第 2 項重新查一次線上真實結構。
2. **`AGENTS.md` 未被 git 追蹤**（第 7 節警示）— `git clone` 不會帶走它，容易被遺漏。
3. **GitHub 存取權限待確認**（第 5 節）— 不確定 Mac 上要用什麼方式驗證（SSH key / GitHub CLI / HTTPS + token），需要劉姐提供或協助設定。
4. **`mac/setup.sh` 完全沒有在真正的 Mac 環境跑過**（第 8.1 節）— 只做過語法檢查，第一次用時要人工確認每一步輸出合理。
5. **Node 版本沒有鎖定**（第 3 節）— `package.json` 沒寫 `engines`，如果 Mac 上裝的 Node 版本跟 Windows 的 `v20.20.2` 差太多（例如用了很新的 Node 22+ 或很舊的版本），`npm install` 或 `vite build` 理論上不太會壞，但沒有在那些版本上實測過，列為待確認風險。
6. **LINE 晚上通知永遠不會觸發（已知問題，排程停用中所以目前沒有影響）**（2.6.1 節）：停用前的晚上排程在台灣 17:00（UTC 09:00），但程式用 `utcHour < 12` 判斷早晚，所以 17:00 那次會被當成早上。以後重新啟用排程時要一起修。

---

*本文件由 Claude Code 於搬機前在 Windows 環境產出，依據實際讀取程式碼、設定檔與 `git status` 撰寫，沒有臆測未確認的內容。所有標記「待確認」的項目，請在 Mac 上實際操作後更新本文件，讓它保持準確。*

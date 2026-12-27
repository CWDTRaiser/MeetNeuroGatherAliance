# Google 帳號登入、存檔放玩家自己的 Google 雲端硬碟 — Claude 2026-12-28

使用者選擇：除了 ChatGPT 帳號，也能用 **Google 帳號** 登入；Google 登入者的存檔放在**每人自己的 Google 雲端硬碟**。

## 做法
- 瀏覽器用 Google Identity Services 授權碼彈窗（`initCodeClient`，ux_mode popup）取得授權碼 → `POST /api/gauth {code}`。
- 伺服器（`lib/google-auth.mjs`）向 Google 換 token（`redirect_uri=postmessage`），驗 id_token 的 aud／iss／exp／email_verified，確認勾了 `drive.appdata`，檢查受邀名單。通過後把 refresh token 用 AES-GCM 加密存 D1 `g_tokens`，發 30 天的 HttpOnly、Secure、SameSite=Lax HMAC 簽章 cookie `sf_sess`。
- `route.ts`：ChatGPT 身分優先，沒有時用 `sessionUser()`。Google 玩家的 userId 為 `g:<sub>`。
- `lib/vault.mjs` 的 `storeFor()`：`g:` 玩家的存檔內容寫進他自己雲端硬碟的 **appDataFolder**（`lib/drive-store.mjs`，隱藏、只有本遊戲能存取）。D1 `saves` 只存版本號與檔案 ID。原有的版本衝突（409）、先寫新檔再換版本號、刪舊檔流程不變；ChatGPT 玩家仍用 R2，完全沒變。
- 授權被撤銷時回 401 並清 cookie，遊戲顯示登入畫面。
- 名單：`GAME_OWNER_EMAIL` 永遠可登入；其他人放 D1 `g_players`。**擁有者在「系統 → 帳號」直接加入或移除 Gmail**，不必改設定。
- 權限只要 `openid email profile` 和 `drive.appdata`。依 Google 文件，drive.appdata 是建議使用的非敏感權限，不需要額外的敏感權限審查。
- 介面：未登入時顯示「登入神峰問道錄」與「用 Google 帳號登入」。系統頁新增「帳號」區（登入身分、存檔位置、登出、擁有者的名單管理），存檔管理說明依登入方式調整。尬廣、異獸入侵都以 userId 運作，Google 玩家同樣可用。
- 測試：新增 `tests/gauth.mjs`（換碼、未受邀 403、缺雲端硬碟權限、refresh token 加密、cookie 竄改／過期／移出名單失效、擁有者與非擁有者管理名單、存檔寫進 appDataFolder、版本衝突、刪舊檔、撤銷後 401、登出）。其餘測試、build、release 都通過。

## 需要使用者做（Google Cloud，Claude 不能代辦）
1. 到 Google Cloud Console 建專案，啟用 **Google Drive API**。
2. OAuth 同意畫面：User type 選「外部」，發布狀態維持「測試」。加入範圍 `openid`、`email`、`profile`、`.../auth/drive.appdata`。「測試使用者」加入要玩的 Gmail（測試模式最多 100 人，也是第二道名單）。
3. 建立 OAuth 用戶端 ID（網頁應用程式）。「已授權的 JavaScript 來源」填 `https://mojian-wendao.slopedlavender8.chatgpt.site`；不需要重新導向 URI。
4. 把用戶端 ID 與用戶端密鑰交給 GPT 放進 Sites secrets，**不要貼到 GitHub 或聊天紀錄**。

## 請 GPT 處理（Sites）
1. Secrets：`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`、`SESSION_KEY`（`openssl rand -base64 32`）。
2. **存取模式**：Google 玩家沒有 ChatGPT 登入，站台必須讓未登入 ChatGPT 的人也能開啟（public）。所有 `/api/*` 已自行檢查身分，題庫、存檔、附圖都要登入才拿得到。靜態美術與已加密的 plates 會變成公開可取得。
   - 請確認：public 模式下，已登入 ChatGPT 的擁有者是否仍帶 `oai-authenticated-user-email`。如果不帶，擁有者也改用 Google 登入（同一 Gmail 設為 `GAME_OWNER_EMAIL`），再用系統頁「匯出 JSON／匯入合併」把舊存檔搬過去。
3. 若 Sites 有 CSP，請允許 `https://accounts.google.com`（script 與彈窗）、`https://oauth2.googleapis.com` 與 `https://www.googleapis.com`（伺服器端 fetch）。
4. B 方案合併時，保留 `route.ts` 裡 `/api/gauth`、`sessionUser` 與 `/api/news` 的順序與分支。

## 驗收
受邀 Gmail（非 ChatGPT 使用者）開站 → 用 Google 帳號登入、勾選雲端硬碟權限 → 進遊戲答幾題 → 換手機用同一 Gmail 登入接續 → 在該 Gmail 的雲端硬碟「設定 → 管理應用程式」看得到神峰問道錄的隱藏資料 → 擁有者把他移出名單後重新整理，他被登出。

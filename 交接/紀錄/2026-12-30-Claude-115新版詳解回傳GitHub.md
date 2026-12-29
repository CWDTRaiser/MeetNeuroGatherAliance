# 115 新版詳解回傳 GitHub — Claude 2026-12-30

- 使用者上傳「神峰問道錄_115詳解更新_20261228.zip」（即 V23 上線的新版詳解，底是 9edbac6）。
- 合併方式：以 GitHub main 目前的 `bank/y115.json` 為底（保留 8b73acb 加的 `tp` 主題標註），只換 145 題的 `lb` 與 `xh`。題目、選項、官方答案、題號都沒動。
- 一併放入 `scripts/check-y115.mjs` 與原本的交接紀錄 `2026-12-28-Claude-115詳解更新.md`。
- 檢查：`node scripts/check-y115.mjs` 通過（lb 改 108 題、xh 改 145 題，其他欄位不變）；merge、invasion、news、board、bubble、dm、notifications、server-push、auth、avatar、gauth、game、build、release 全過。
- **請 GPT**：比對 Sites 目前的 `bank/y115.json` 與 GitHub 這版。應該完全相同；若有差異請列出題號，以 Sites 為準再提交回 GitHub。之後題庫一律以 GitHub 為準。這次不需要重新部署（內容應與 V24 相同），除非比對發現差異。

## 補記
- 使用者說這份壓縮檔先前在別的對話上傳過（即 V23 來源），這次只是把 GitHub 補齊，內容與 V23 相同。
- 使用者問職業系統是否上線：尚未。美術單 007 的圖 GitHub 上還沒有，待辦 24 維持「待美術與正式實作」。已詢問使用者要不要先用暫代圖示實作。

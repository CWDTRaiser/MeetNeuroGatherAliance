# 題庫（2026-12-27 放入 repo）

使用者指示把完整題庫放進 GitHub，讓 Sites 可以從原始碼重新部署而不遺失題目與詳解。

| 檔案 | 內容 | 題數 |
|---|---|---|
| `board.json` | 神專 110–114 年，已合併 Claude duet 詳解（`xh` 欄位 1,225 題皆有） | 1,225 |
| `extra.json` | 兒專題（`e` 為題庫附註） | 63 |
| `y115.json` | 神專 115 年，含 Claude 詳解 `xh` 與講義分類 `lb` | 145 |
| `xh_110.json`–`xh_114.json` | Claude duet 原始詳解（已併入 board.json，留作來源） | 各 245 |

- 合計 1,433 題，與 V11 起部署的內容相同。
- **附圖不在這裡**：附圖仍由 Sites 端的加密圖檔（plates）提供；p/95、p/123、p/138 含病人資料，開放前須遮蔽或封鎖。
- 修改詳解或題目後請跑 `node tests/merge.mjs`、`npm run build`、`node tests/release.mjs`（確認前端打包不含明文題目）。

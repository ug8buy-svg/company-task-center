# mac/ 資料夾說明

這個資料夾不是「把 Windows 腳本轉成 Mac 版」，因為搬機前檢查過整個專案，**沒有找到任何 `.bat` / `.ps1` / `.vbs` 或寫死的 Windows 路徑**（詳見專案根目錄 `HANDOFF.md` 第 8 節）。這是一個純 Node.js + 雲端服務（Supabase/Vercel）的專案，本質上就是跨平台的。

這裡只放一個**輔助性質、非必須**的腳本：

- `setup.sh`：把 `HANDOFF.md` 第 4 節「如何在 Mac 從零啟動」裡可以自動化的部分串起來跑一次（檢查 Node 版本、`npm install`），並提醒你還有哪些步驟需要手動做（放 `.env`、`supabase login`/`link`、`vercel link`——這些都需要互動式瀏覽器授權，腳本不會幫你自動做）。

**這個腳本只用 `bash -n` 做過語法檢查，尚未在真正的 Mac 環境上實測過。** 第一次執行前請先讀過內容。

用法：
```bash
cd 公司任務中心
bash mac/setup.sh
```

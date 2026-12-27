// 存檔內容放在玩家自己的 Google 雲端硬碟 appDataFolder（隱藏的本遊戲專用資料夾）。
// D1 只記版本號與檔案 ID；內容不經過 R2。介面與 R2 相同：get(key)→物件或 null、put(text)→key、del(key)。
import {driveToken} from './google-auth.mjs';
const API = 'https://www.googleapis.com';
export function driveStore(env, userId, post = fetch) {
  const sub = userId.slice(2);
  const auth = async () => ({Authorization: 'Bearer ' + await driveToken(env, sub, post)});
  return {
    async get(key) {
      const r = await post(`${API}/drive/v3/files/${encodeURIComponent(key.slice(6))}?alt=media`, {headers: await auth()});
      if (r.status === 404) return null;
      if (!r.ok) throw Object.assign(Error('drive get ' + r.status), {status: 502});
      return r.json();
    },
    async put(text) {
      const b = 'sf' + crypto.randomUUID().replaceAll('-', '');
      const meta = JSON.stringify({name: 'shenfeng-save.json', parents: ['appDataFolder'], mimeType: 'application/json'});
      const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${b}--`;
      const r = await post(`${API}/upload/drive/v3/files?uploadType=multipart&fields=id`, {method: 'POST', headers: {...await auth(), 'Content-Type': 'multipart/related; boundary=' + b}, body});
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.id) throw Object.assign(Error('drive put ' + r.status), {status: 502});
      return 'drive:' + d.id;
    },
    async del(key) {
      await post(`${API}/drive/v3/files/${encodeURIComponent(key.slice(6))}`, {method: 'DELETE', headers: await auth()}).catch(() => {});
    }
  };
}

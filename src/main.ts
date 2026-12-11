/* G2 提詞器 0.2 — 跟著 talks-site 的簡報翻頁，鏡片顯示該頁逐字稿；戒指可翻頁
 *
 *  ┌──────────────────────────────┐
 *  │ 12/18                00:09:42 │ head：每秒只更新這一格
 *  │ 逐字稿（7～8 行，戒指上下滑捲動） │ body：容器原生捲動
 *  │ 彈幕：最新一則                  │ dm
 *  └──────────────────────────────┘
 * 網址參數：?u=<單元 id>（預設 acgct）、?base=<talks-site 網址>
 * 戒指：單擊＝下一頁、雙擊＝上一頁（寫 remote/{單元}，由老師的控台代為換頁，需要眼鏡碼）
 *       長按＝選單：3 秒內單擊＝計時歸零、再長按＝離開 app。
 * 實測（0.0.2）：中文 1 字 20px、行高 27px；建立頁面時內容上限約 1,000 bytes，長文一律用 upgrade 送。 */
import {
  waitForEvenAppBridge,
  TextContainerProperty,
  CreateStartUpPageContainer,
  TextContainerUpgrade,
  OsEventTypeList,
} from '@evenrealities/even_hub_sdk'
import { measureTextWrap } from '@evenrealities/pretext'

declare global {
  interface Window {
    DECK?: { title: string; total: number; slides: { body?: string; notes?: string }[] }
    C3DSync?: { create(unit: string, role: string): Sync }
  }
}
interface Sync {
  mode?: string
  error?: string
  onAuth(cb: (s: Sync) => void): void
  onSession(cb: (s: { slide?: number }) => void): void
  onMsg(cb: (m: { kind: string; text: string }) => void): void
  user?: unknown
  db?: { collection(c: string): { doc(d: string): { set(v: object): Promise<void> } } }
}

const q = new URLSearchParams(location.search)
const UNIT = q.get('u') || 'acgct'
const BASE = (q.get('base') || 'https://otaru-talks.web.app').replace(/\/$/, '')
const KEY_LS = 'g2prompter:key:' + UNIT
const store = { get: (k: string) => { try { return localStorage.getItem(k) || '' } catch { return '' } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* 沒有儲存空間就只在這次有效 */ } } }
if (q.get('k')) store.set(KEY_LS, q.get('k')!.toUpperCase())
let KEY = store.get(KEY_LS)

const W = 576, PAD = 2, INNER = W - PAD * 2
const HEAD_H = 32, DM_H = 32, BODY_Y = HEAD_H, BODY_H = 288 - HEAD_H - DM_H

const $ = (id: string) => document.getElementById(id)!
const phone = (msg: string) => { $('info').textContent = msg }
const phoneLog = (msg: string) => {
  const d = document.createElement('div'); d.className = 'row'
  d.textContent = `${new Date().toLocaleTimeString()}  ${msg}`; $('log').prepend(d)
}

/* 手機畫面：輸入控台上顯示的眼鏡碼 */
const keyInput = $('key') as HTMLInputElement
keyInput.value = KEY
$('keysave').onclick = () => { KEY = keyInput.value.trim().toUpperCase(); keyInput.value = KEY; store.set(KEY_LS, KEY); phoneLog(KEY ? '眼鏡碼已儲存' : '眼鏡碼已清除') }

/* ── 排版工具 ── */
const width = (s: string) => (s ? measureTextWrap(s, 100000).lineWidths[0] ?? 0 : 0)
const SPACE = width('a a') - width('aa') || 6
function spread(left: string, right: string) {
  const gap = Math.max(1, Math.floor((INNER - width(left) - width(right) - 4) / SPACE))
  return left + ' '.repeat(gap) + right
}
function fitOneLine(s: string) {
  if (width(s) <= INNER) return s
  const cs = [...s]
  while (cs.length && width(cs.join('') + '…') > INNER) cs.pop()
  return cs.join('') + '…'
}
/* 講稿清理：去掉 Markdown 粗體；其餘（※ 提醒、括號裡的停頓指示）保留 */
const clean = (s: string) => s.replace(/\*\*/g, '').replace(/\n{3,}/g, '\n\n').trim()

const hhmmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return [s / 3600, (s / 60) % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':')
}

const loadJs = (src: string) => new Promise<void>((ok, no) => {
  const e = document.createElement('script'); e.src = src
  e.onload = () => ok(); e.onerror = () => no(new Error('載入失敗：' + src))
  document.head.appendChild(e)
})

/* ── 眼鏡 ── */
phone(`v0.2.0 · 單元 ${UNIT} · 等待眼鏡…`)
const bridge = await waitForEvenAppBridge()
const box = (id: number, name: string, y: number, h: number, content: string, capture: 0 | 1) =>
  new TextContainerProperty({
    xPosition: 0, yPosition: y, width: W, height: h, borderWidth: 0, borderColor: 5,
    paddingLength: PAD, containerID: id, containerName: name, content, isEventCapture: capture,
  })
const res = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
  containerTotalNum: 3,
  textObject: [
    box(1, 'head', 0, HEAD_H, '連線中…', 0),
    box(2, 'body', BODY_Y, BODY_H, '載入簡報…', 1),
    box(3, 'dm', 288 - DM_H, DM_H, '', 0),
  ],
}))
phoneLog(`建立頁面：${res === 0 ? '成功' : '失敗 ' + res}`)

/* upgrade 依序送，避免快速翻頁時互相蓋掉 */
let chain: Promise<unknown> = Promise.resolve()
const last: Record<number, string> = {}
function put(id: number, name: string, content: string) {
  if (last[id] === content) return
  last[id] = content
  chain = chain.then(() => bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: id, containerName: name, content })))
}

/* ── 狀態 ── */
let slide = -1, total = 0, t0 = Date.now(), flashUntil = 0, flashMsg = ''
const head = () => {
  const left = total ? `${slide + 1}/${total}` : '—'
  const right = Date.now() < flashUntil ? flashMsg : hhmmss(Date.now() - t0)
  put(1, 'head', spread(left, right))
}
setInterval(head, 1000)
const flash = (msg: string) => { flashMsg = msg; flashUntil = Date.now() + 2000; head() }

function showSlide(n: number) {
  const D = window.DECK!
  n = Math.max(0, Math.min(D.slides.length - 1, n))
  if (n === slide) return
  slide = n
  const notes = clean(D.slides[n].notes || '') || '（這頁沒有講稿）'
  put(2, 'body', notes)
  head()
  const lines = measureTextWrap(notes, INNER).lineCount
  phone(`v0.2.0 · ${D.title} · 第 ${n + 1}/${total} 頁 · ${lines} 行 · ${new TextEncoder().encode(notes).length} bytes`)
}

/* ── 戒指 ── */
let sync: Sync | null = null, armed = 0
async function remote(cmd: 'next' | 'prev') {
  if (!KEY) { flash('未設定眼鏡碼'); phoneLog('請先輸入控台上的眼鏡碼'); return }
  if (!sync?.db || !sync.user) { flash('尚未連線'); return }
  flash(cmd === 'next' ? '下一頁 →' : '← 上一頁')
  try {
    const fb = (window as unknown as { firebase: { firestore: { FieldValue: { serverTimestamp(): unknown } } } }).firebase
    await sync.db.collection('remote').doc(UNIT).set({ k: KEY, cmd, n: Date.now(), ts: fb.firestore.FieldValue.serverTimestamp() })
  } catch (e) {
    const m = (e as Error).message
    flash(/permission/i.test(m) ? '眼鏡碼不對或控台未部署' : '送出失敗')
    phoneLog('翻頁失敗：' + m)
  }
}
bridge.onEvenHubEvent(ev => {
  const s = ev.sysEvent
  if (!s) return
  const t = s.eventType ?? OsEventTypeList.CLICK_EVENT
  const inMenu = Date.now() < armed
  if (t === OsEventTypeList.LONG_PRESS_EVENT) {
    if (inMenu) { armed = 0; put(1, 'head', '再見'); phoneLog('長按兩次：離開'); setTimeout(() => bridge.shutDownPageContainer(0), 300); return }
    armed = Date.now() + 3000; flashMsg = '單擊歸零・長按離開'; flashUntil = armed; head()
  } else if (t === OsEventTypeList.CLICK_EVENT) {
    if (inMenu) { armed = 0; t0 = Date.now(); flash('計時歸零'); phoneLog('計時歸零'); return }
    remote('next')
  } else if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    if (inMenu) { armed = 0; flashUntil = 0; head(); return }
    remote('prev')
  } else if (t === OsEventTypeList.SYSTEM_EXIT_EVENT || t === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    phoneLog('系統關閉 app')
  }
})

/* ── talks-site ── */
try {
  await loadJs(`${BASE}/${UNIT}/deck-data.js`)
  await loadJs(`${BASE}/${UNIT}/deck-notes.js`)
  await loadJs(`${BASE}/engine/firebase-config.js`)
  await loadJs(`${BASE}/engine/sync.js`)
  total = window.DECK!.slides.length
  phoneLog(`簡報載入：${window.DECK!.title}（${total} 頁）`)

  sync = window.C3DSync!.create(UNIT, 'view')
  sync.onAuth(s => {
    phoneLog(`同步：${s.mode}${s.error ? ' · 錯誤 ' + s.error : ''}`)
    if (s.error) put(3, 'dm', fitOneLine('同步錯誤：' + s.error))
  })
  sync.onSession(s => showSlide(s.slide ?? 0))
  sync!.onMsg(m => { if (m.kind === 'dm') put(3, 'dm', fitOneLine('彈幕：' + m.text)) })
} catch (e) {
  const msg = (e as Error).message
  phoneLog(msg)
  put(2, 'body', fitOneLine(msg))
}

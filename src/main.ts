/* G2 提詞器 — 第 0 版：事件記錄 + 排版量測
 *
 * 一次測完交接文件 §8 的 2～4 步：
 *   ① 頂端每秒更新計時器 → 看局部更新會不會閃
 *   ② 中間放一段 325 字的中文（ACGCT 最長那頁的長度）→ 看一屏幾行、幾字，能不能原生捲動
 *   ③ 每個輸入事件都記錄 type + eventSource → 確認左右鏡腳、戒指分不分得開，長按收不收得到
 * 鏡片上顯示最近 3 筆；手機畫面顯示完整紀錄，可直接截圖回報。
 * 這一版刻意不綁「雙擊離開」，離開請用系統選單。 */
import {
  waitForEvenAppBridge,
  TextContainerProperty,
  CreateStartUpPageContainer,
  TextContainerUpgrade,
  OsEventTypeList,
  EventSourceType,
} from '@evenrealities/even_hub_sdk'

const W = 576
// LVGL 行高固定 27px（官方 text-heavy 範本的註解）
const HEAD_H = 32
const LOG_H = 64
const BODY_Y = HEAD_H + LOG_H

const SAMPLE =
  '【測試稿 325 字】這是一段用來量測鏡片排版的中文文字，長度和 ACGCT 簡報最長的第十四頁講稿差不多。' +
  '請看這一屏最多能放幾行、每行幾個字，以及字有沒有被切掉。接下來請用戒指上下滑動，看看這個區塊會不會自己捲動；' +
  '如果會捲，請注意捲到最底和最頂的時候，手機上的紀錄有沒有出現 SCROLL_BOTTOM 或 SCROLL_TOP。' +
  '如果不會捲，代表捲動要由程式自己切段處理。另外請觀察最上面那一行的計時器，它每秒更新一次，' +
  '理想狀況是只有那一行在變，這段文字完全不閃。如果這段文字跟著每秒閃一下，就代表局部更新有問題，' +
  '需要換別的做法。測試手勢的順序建議是：戒指單擊、雙擊、上滑、下滑、長按；左鏡腳單擊、雙擊、長按；' +
  '右鏡腳單擊、雙擊、長按。每做一個就看一下手機上多了哪一筆紀錄。全部做完後，把手機畫面截圖傳回來就可以了。' +
  '最後一行用來確認尾端有沒有顯示出來：一二三四五六七八九十。【完】'

const SRC: Record<number, string> = {
  [EventSourceType.TOUCH_EVENT_FROM_RING]: '戒指',
  [EventSourceType.TOUCH_EVENT_FROM_GLASSES_L]: '左鏡腳',
  [EventSourceType.TOUCH_EVENT_FROM_GLASSES_R]: '右鏡腳',
  [EventSourceType.TOUCH_EVENT_FORM_DUMMY_NULL]: '來源0',
}
const TYPE: Record<number, string> = {
  0: '單擊', 1: '捲到頂/上滑', 2: '捲到底/下滑', 3: '雙擊',
  4: '進入前景', 5: '離開前景', 6: '異常離開', 7: '系統離開',
  9: '長按開始', 10: '長按放開',
}

const phoneLog = document.getElementById('log')!
const phoneInfo = document.getElementById('info')!
const lensLog: string[] = []
const t0 = Date.now()
let n = 0

const hhmmss = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return [s / 3600, (s / 60) % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':')
}

phoneInfo.textContent = `SDK 0.0.16 · 啟動 ${new Date().toLocaleTimeString()} · 等待眼鏡連線…`

const bridge = await waitForEvenAppBridge()

const text = (id: number, name: string, y: number, h: number, content: string, capture: 0 | 1) =>
  new TextContainerProperty({
    xPosition: 0, yPosition: y, width: W, height: h,
    borderWidth: 0, borderColor: 5, paddingLength: 2,
    containerID: id, containerName: name, content, isEventCapture: capture,
  })

/* 建立頁面時每個容器只放短字：0.0.1 版把 1,094 bytes 的長文直接塞進建立頁面，
   被宿主判為 invalid（1）。推測上限是 1,000 bytes 而不是 1,000 字，長文改用 upgrade 送。 */
const say = (msg: string) => { phoneInfo.textContent += ' · ' + msg }
let res = await bridge.createStartUpPageContainer(
  new CreateStartUpPageContainer({
    containerTotalNum: 3,
    textObject: [
      text(1, 'head', 0, HEAD_H, '事件測試 00:00:00', 0),
      text(2, 'log', HEAD_H, LOG_H, '請操作戒指或鏡腳…', 0),
      text(3, 'body', BODY_Y, 288 - BODY_Y, '載入中…', 1),
    ],
  }),
)
phoneInfo.textContent = `SDK 0.0.16 · v0.0.2 · 三容器版面：${res === 0 ? '成功' : '失敗 ' + res}`
if (res !== 0) {
  /* 退回官方範本的單一全螢幕容器，確認是版面問題還是整個環境的問題 */
  res = await bridge.createStartUpPageContainer(
    new CreateStartUpPageContainer({ containerTotalNum: 1, textObject: [text(1, 'head', 0, 288, '單容器測試：如果看得到這行，代表三容器版面不被接受', 1)] }),
  )
  say(`單容器：${res === 0 ? '成功' : '失敗 ' + res}`)
}
const upgrade = (id: number, name: string, content: string) =>
  bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: id, containerName: name, content }))

/* ② 長文用 upgrade 送（上限 2,000），結果寫在手機上 */
const bytes = new TextEncoder().encode(SAMPLE).length
const ok = await upgrade(3, 'body', SAMPLE)
say(`長文 ${[...SAMPLE].length} 字／${bytes} bytes：${ok ? '成功' : '失敗'}`)

/* ① 計時器：只更新 head */
setInterval(() => upgrade(1, 'head', `事件測試  #${n}  ${hhmmss(Date.now() - t0)}`), 1000)

/* ③ 事件記錄 */
function record(kind: string, type: number | undefined, source: number | undefined, raw: unknown) {
  n += 1
  const t = type ?? 0 /* CLICK=0 在 protobuf 裡會被省略 */
  const label = `${TYPE[t] ?? 'type' + t}・${source === undefined ? '無來源' : SRC[source] ?? '來源' + source}`
  lensLog.unshift(`${n}. ${label}`)
  lensLog.length = Math.min(lensLog.length, 3)
  upgrade(2, 'log', lensLog.join('\n'))

  const row = document.createElement('div')
  row.className = 'row'
  row.innerHTML = `<b>${n}. ${label}</b> <span>${kind} · ${hhmmss(Date.now() - t0)}</span><code>${JSON.stringify(raw)}</code>`
  phoneLog.prepend(row)
}

bridge.onEvenHubEvent(event => {
  if (event.sysEvent) {
    const s = event.sysEvent
    if (s.eventType === OsEventTypeList.IMU_DATA_REPORT) return
    record('sysEvent', s.eventType, s.eventSource, s)
  }
  if (event.textEvent) record('textEvent', event.textEvent.eventType, undefined, event.textEvent)
  if (event.listEvent) record('listEvent', event.listEvent.eventType, undefined, event.listEvent)
})

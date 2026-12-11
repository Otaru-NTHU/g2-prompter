# g2-prompter

Even Realities G2 智慧眼鏡的提詞器，和 [talks-site](https://github.com/Otaru-NTHU/talks-site) 的簡報同步。

**目前版本：0.0.1 事件測試版** — 測量鏡片排版、局部更新是否閃爍、戒指與左右鏡腳的事件來源。

## 在眼鏡上執行

推到 `main` 後 GitHub Actions 會自動部署到 GitHub Pages。在裝了 evenhub CLI 的電腦上：

```bash
npm install -g @evenrealities/evenhub-cli
evenhub qr --url "https://otaru-nthu.github.io/g2-prompter/"
```

用 Even App「Even Hub」分頁右上角的 **Scan QR** 掃描。

本機開發（手機與電腦同一個 Wi-Fi）：

```bash
npm install
npm run dev
evenhub qr --url "http://<電腦的區網 IP>:5173"
```

## 操作對應（規劃）

| 來源 | 手勢 | 動作 |
|---|---|---|
| 戒指 | 上滑／下滑 | 捲動小抄 |
| 戒指 | 雙擊 | 下一頁 |
| 左鏡腳 | 雙擊 | 上一頁 |
| 右鏡腳 | 雙擊 | 下一頁（備援） |

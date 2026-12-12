# HTML スライド編集（デスクトップ版）

HTML のスライドを、PowerPoint のように画面の上で直せる無料のアプリです。Web 版は https://terasu.koromo.io/tools/html-slide-editor にあります。このリポジトリは配布用で、アプリのソースは置いていません。

## ダウンロード

### Mac（Apple シリコン、macOS 13 以降）

[HTML-Slide-Editor-mac-arm64.dmg](https://github.com/koromo-ai/html-slide-editor/releases/latest/download/HTML-Slide-Editor-mac-arm64.dmg)

1. DMG を開き、アプリを『アプリケーション』にドラッグします。
2. アプリを開きます。Apple の確認（公証）を受けているので、そのまま開けます。

Intel の Mac には対応していません。[Web 版](https://terasu.koromo.io/tools/html-slide-editor)をお使いください。

### Windows（64 ビット、Windows 10 以降）

[HTML-Slide-Editor-windows-x64.zip](https://github.com/koromo-ai/html-slide-editor/releases/latest/download/HTML-Slide-Editor-windows-x64.zip)

1. zip を右クリックして『すべて展開』を選びます（展開せずに中を開くと起動しません）。
2. 展開したフォルダの中の『HTML-Slide-Editor』フォルダを開き、『HTML-Slide-Editor』（種類: アプリケーション）を開きます。
3. 署名していないので、「Windows によって PC が保護されました」と出たら『詳細情報』→『実行』を押します。

使わなくなったら、Mac はアプリをゴミ箱へ、Windows はフォルダごと削除してください。

## ファイルが正しいかを確かめる

各 Release の添付は、公開の後に差し替えられない設定です。落としたファイルの SHA-256 を、Release のページの各ファイルの横に出る値と比べてください。

- Mac（ターミナル）: `cd ~/Downloads && shasum -a 256 HTML-Slide-Editor-mac-arm64.dmg`
- Windows（PowerShell）: `cd $HOME\Downloads; Get-FileHash HTML-Slide-Editor-windows-x64.zip`

大文字・小文字の違いは気にしなくてかまいません。

## このリポジトリの中身

- `.github/workflows/smoke-windows.yml`: 公開の前に、Windows 版が起動することを自動で確かめるワークフロー
- `scripts/smoke.mjs`: その確かめの台本

運営: 衣株式会社（[Terasu](https://terasu.koromo.io)）

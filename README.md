# ari-preview-editor

「文章アリの穴NEO」専用のリアルタイム執筆・組版確認ツールです。

本番サイト `ari-no-ana-neo` の投稿画面を複製するのではなく、**執筆中の本文を左右分割で即時確認すること**に役割を限定しています。Supabaseへの投稿機能は持ちません。

## 主な機能

- 左: 原稿入力 / 右: リアルタイムプレビュー
- 本文のブラウザ自動保存・復元
- 本番と同じ `jisage-core` と字下げポリシー
- 本文文字数（空白・改行除外）
- 400字詰め原稿用紙換算
- 脚注・URL自動リンク・日本語組版
- 「本文のみ」と「本番表示」の切り替え
- 本番表示用のタイトル・副題・作者名・作者メッセージ確認

## 本番との関係

**正本は `ari-no-ana-neo` です。**

`ari-no-ana-neo` から次の表示資産が GitHub Actions で一方向同期されます。

- `components/FootnoteRenderer.tsx`
- `styles/footnote-renderer.css`
- 組版用フォント
- フォントライセンス

字下げは本番と同じ固定版の `jisage-core` と、本番 `services/jisageAdapter.ts` と同じポリシーを使用します。投稿データや認証情報は扱いません。

## 開発

Node.js 22 以上を推奨します。

```bash
npm ci
npm run dev
```

ブラウザで http://localhost:3000 を開きます。

本番ビルド:

```bash
npm run build
```

## 運用方針

レンダラーや共有組版CSSは `ari-preview-editor` 側で直接改変せず、`ari-no-ana-neo` 側を修正して自動同期します。左右分割UIや執筆支援UIはこのリポジトリ側で管理します。

# 開発・保守ガイド

この文書は `ari-preview-editor` の保守者向けです。利用方法はルートの [README.md](../README.md) を参照してください。

## 役割

`ari-preview-editor` は「文章アリの穴NEO」専用の執筆・組版確認環境です。

担当範囲:

- 左右分割リアルタイム編集
- ブラウザ内の下書き保存
- 文字数・原稿用紙換算
- 本番相当プレビュー
- 執筆支援UI

担当しない範囲:

- 投稿
- 認証
- Supabase操作
- 公開済みデータの編集

**完成原稿を本体へ渡す方法は手動コピーが正式仕様です。**

## 表示ロジックの正本

表示ロジックの正本は `imagawatatsuya/ari-no-ana-neo` です。

記事の外枠と操作は ArticleLayout.tsx、NearbyPreview.tsx、PreviewReturnButton.tsx、版面は styles/article-layout.css、原稿枚数は lib/manuscriptCount.ts を本体から同期します。正確な一覧は sync-editor.mjs の files を参照してください。

| ari-no-ana-neo | ari-preview-editor |
|---|---|
| `components/AnnotationTools.tsx` | `components/AnnotationTools.tsx` |
| `components/ManuscriptEditor.tsx` | `components/ManuscriptEditor.tsx` |
| `components/ManuscriptEditor.css` | `components/ManuscriptEditor.css` |
| `components/FootnoteRenderer.tsx` | `components/FootnoteRenderer.tsx` |
| `styles/footnote-renderer.css` | `styles/footnote-renderer.css` |
| `shared/editorIndentation.ts` | `lib/editorIndentation.ts` |
| `assets/fonts/*.woff2` | `assets/fonts/*.woff2` |
| `public/licenses/OFL-Noto-Serif-JP.txt` | `public/licenses/OFL-Noto-Serif-JP.txt` |

これらを変更したい場合は、原則として `ari-no-ana-neo` 側を修正してください。

## 自動同期

workflow:

```text
.github/workflows/sync-from-neo.yml
```

動作:

1. preview-editor 自身をcheckout
2. 公開 `ari-no-ana-neo` のmainを取得
3. 同期対象ファイルをコピー
4. 差分がある場合だけbot commit
5. 読み取り専用ジョブで同期元のコミットを固定し、変更時にLint、ビルド、同じ版の本体による版面・操作・保存試験を実行
6. 別ジョブで同期元の先端を再確認し、許可済みの既存ファイルの差分だけをmainへ通常pushする。同期候補のコードは書き込みジョブで実行しない。配信は再検証後に行う。大きな変更は自動反映せず、手元で同期してPRを作る。

PR と Pages 配信前に本体の公開記事と単体エディタを比較します。原稿には公開サンプルと合成データを使います。版面・校正・既存下書きの保持を確認できなければ配信を停止します。

配信に失敗した場合は `main.yml` を手動実行できます。同期差分がない場合は配信を省略します。

定期実行は毎時17分です。必要な場合は GitHub Actions から手動実行できます。

クロスリポジトリ用PATや `PREVIEW_EDITOR_SYNC_TOKEN` は使用しません。

## preview-editor 固有ファイル

主な固有領域:

- `app/page.tsx` — 執筆UI
- `app/globals.css` — preview-editor 固有画面 + 本番プレビュー補助
- `lib/editorText.ts` — 共通の文字数計算と字下げの再公開
- `.github/workflows/main.yml` — GitHub Pages
- `.github/workflows/sync-from-neo.yml` — 本体からのpull同期

同期対象ファイルと固有ファイルの責務を混ぜないでください。

## ローカル実行

Node.js 22以上を使用します。

```bash
npm ci
npm run dev
```

通常は http://localhost:3000 で確認できます。

本番相当の静的ビルド:

```bash
npm run build
```

## 変更時の確認

UI変更時:

1. 原稿入力が即時プレビューされる
2. 自動保存・再読込復元が動く
3. 「本文のみ」「本番表示」が切り替わる
4. 自動字下げあり / なしが切り替わる
5. 脚注のスクロール / ツールチップが動く
6. 文字数・原稿用紙換算が更新される
7. 長文でも左右ペインが破綻しない

表示ロジック変更時は `ari-no-ana-neo` 側で検証し、同期後にpreview-editorでも表示を確認します。

## READMEの方針

ルート `README.md` は利用者向けの取扱説明書です。

以下はREADMEに蓄積しません。

- 作業履歴
- PRの経緯
- 一時的な不具合の記録
- 「今回何を変更したか」という開発ログ
- 将来やるかもしれない作業の雑多なTODO

保守上必要な恒久仕様だけを、この `docs/` 以下へ整理して残します。

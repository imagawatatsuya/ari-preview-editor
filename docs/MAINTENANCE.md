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

原稿JSONでタイトル・副題・作者名・作者メッセージ・本文・字下げ・プレビュー設定を渡します。本体のプレビューは公開版に固定されます。TXTと貼り付けは本文だけです。ファイルは平文で、利用者の明示操作で読み書きします。通常保存はこのブラウザの localStorage に1件です。一時編集では通常の保存原稿を読み書きしません。

## 表示ロジックの正本

表示ロジックの正本は `imagawatatsuya/ari-no-ana-neo` です。

記事の外枠と操作は ArticleLayout.tsx、NearbyPreview.tsx、PreviewReturnButton.tsx、版面は styles/article-layout.css、原稿枚数は lib/manuscriptCount.ts を本体から同期します。正確な一覧は sync-editor.mjs の files を参照してください。

| ari-no-ana-neo | ari-preview-editor |
|---|---|
| `components/ManuscriptFile.tsx`、`lib/manuscriptFile.ts` | 同名（原稿ファイルの入出力） |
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

[同期ワークフロー](../.github/workflows/sync-from-neo.yml) は次の順で動きます。

1. 本体のmainを取得します。定期実行では取り込み元と共有ファイル・package.jsonが一致すればインストールを省略します。
2. 読み取り専用ジョブで許可リストに沿って同期し、ハッシュと依存関係を確認します。差分がある場合だけLint、ビルド、本体と組み合わせた表示・操作・保存試験を実行します。
3. 別のジョブで本体の先端を再確認します。許可された既存ファイルの変更だけを適用し、コミットしてmainへpushします。書き込みジョブでは候補コードを実行しません。
4. 配信前に再検証します。ファイルの追加や大きな差分は手元で同期し、PRで確認します。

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
8. JSONで本体と往復し、作者メッセージの空行が編集後も残る
9. 原稿情報がある状態で別のTXTを開き、新規では情報を消去、本文差し替えでは保持、キャンセルでは全文を維持する
10. 一時編集で通常の保存原稿が変化せず、使い方の案内が実際のボタンと一致する

保存通知の変更時は本体の対応表に従い、専用シェルで `ARI_EDITOR_OUT` と `ARI_EDITOR_FEEDBACK=1` を設定して単体比較を実行する。連続入力の保存通知、再読み込み、競合、保存失敗、一時編集を確認する。表示用の500msの待機を保存処理や未保存判定に使わない。

見出し・フォーカス変更時は上記の比較に `ARI_EDITOR_FOCUS=1` を追加する。先頭のTabでスキップリンク、Enterで本文へ移動できること、プレビューから編集に戻ると選択範囲も戻ることを確認する。同期した脚注の復帰修正も同じ比較で検査する。脚注を開いてすぐ本文へ戻り、クリック判定の終了後も元の番号にフォーカスが残ることを確認する。VoiceOver実機確認の項目は本体の開発ガイドを参照。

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

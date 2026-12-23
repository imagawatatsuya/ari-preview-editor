'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnnotationTools, editPreviewNote, type Revision } from '@/components/AnnotationTools';
import { ManuscriptEditor, type EditorHandle } from '@/components/ManuscriptEditor';
import { FootnoteRenderer, FootnoteMode } from '@/components/FootnoteRenderer';
import { focusPreviewPosition } from '@/components/usePreviewReturn';
import {
  AuthorIndentMode,
  countBodyCharacters,
  formatManuscriptPages,
  formatReaderBody,
} from '@/lib/editorText';

const FOOTNOTE_MODE_KEY = 'ari_footnote_mode';
const DRAFT_KEY = 'ari_preview_editor_draft_v2';

type PreviewMode = 'body' | 'production';
type SaveState = 'loading' | 'saving' | 'saved' | 'error';

type EditorDraft = {
  title: string;
  subtitle: string;
  author: string;
  authorMessage: string;
  content: string;
  authorIndentMode: AuthorIndentMode;
  previewMode: PreviewMode;
};

const DEFAULT_TEXT = `ここは文章アリの穴NEO専用リアルタイム執筆環境です。

本文を入力すると、右側に本番と同じ脚注・日本語組版が反映されます。
自動字下げを有効にすると、本番と同じ規則で段落字下げを確認できます。

脚注の例です[^1]。

[^1]: 脚注本文です。
`;

const formatPreviewDate = (): string => {
  const d = new Date();
  const weekDays = ['日', '月', '火', '水', '木', '金', '土'];
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}/${month}/${day}(${weekDays[d.getDay()]}) ${hours}:${minutes}`;
};

export default function Home() {
  const area = useRef<HTMLTextAreaElement>(null);
  const editor = useRef<EditorHandle>(null);
  const [hint, setHint] = useState('');
  const apply = (revision: Revision) => {
    const scroll = area.current?.scrollTop ?? 0;
    setContent(revision.text);
    setHint(revision.hint ?? '');
    requestAnimationFrame(() => editor.current?.reveal(revision, scroll));
  };
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [author, setAuthor] = useState('');
  const [authorMessage, setAuthorMessage] = useState('');
  const [content, setContent] = useState(DEFAULT_TEXT);
  const [authorIndentMode, setAuthorIndentMode] = useState<AuthorIndentMode>('none');
  const [footnoteMode, setFootnoteMode] = useState<FootnoteMode>('scroll');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('production');
  const [showSettings, setShowSettings] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('loading');

  const previewDate = useMemo(() => formatPreviewDate(), []);
  const bodyCharacters = useMemo(() => countBodyCharacters(content), [content]);
  const manuscriptPages = useMemo(() => formatManuscriptPages(content), [content]);

  useEffect(() => {
    try {
      const savedFootnoteMode = localStorage.getItem(FOOTNOTE_MODE_KEY);
      if (savedFootnoteMode === 'tooltip' || savedFootnoteMode === 'scroll') {
        setFootnoteMode(savedFootnoteMode);
      }

      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<EditorDraft>;
        if (typeof draft.content === 'string') setContent(draft.content);
        if (typeof draft.title === 'string') setTitle(draft.title);
        if (typeof draft.subtitle === 'string') setSubtitle(draft.subtitle);
        if (typeof draft.author === 'string') setAuthor(draft.author);
        if (typeof draft.authorMessage === 'string') setAuthorMessage(draft.authorMessage);
        if (draft.authorIndentMode === 'none' || draft.authorIndentMode === 'jisage') {
          setAuthorIndentMode(draft.authorIndentMode);
        }
        if (draft.previewMode === 'body' || draft.previewMode === 'production') {
          setPreviewMode(draft.previewMode);
        }
      }
      setSaveState('saved');
    } catch {
      setSaveState('error');
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    setSaveState('saving');
    const timer = window.setTimeout(() => {
      const draft: EditorDraft = {
        title,
        subtitle,
        author,
        authorMessage,
        content,
        authorIndentMode,
        previewMode,
      };

      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [title, subtitle, author, authorMessage, content, authorIndentMode, previewMode, hydrated]);

  const handleFootnoteModeChange = (mode: FootnoteMode) => {
    setFootnoteMode(mode);
    try {
      localStorage.setItem(FOOTNOTE_MODE_KEY, mode);
    } catch {
      // The editor still works even when browser storage is unavailable.
    }
  };

  const clearDraft = () => {
    if (!window.confirm('入力中の原稿と保存済み下書きを消去しますか？')) return;
    setTitle('');
    setSubtitle('');
    setAuthor('');
    setAuthorMessage('');
    setContent('');
    setAuthorIndentMode('none');
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // Ignore storage failures; state has already been cleared.
    }
  };

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.isComposing || event.defaultPrevented || document.querySelector('[role="dialog"], .footnote-tooltip, .margin-layer')) return;
      if ((event.target as Element)?.closest('input,textarea,select,button')) return;
      if (event.key === 'Escape' || ((event.ctrlKey || event.metaKey) && event.key === 'Enter')) {
        const box = area.current;
        if (box) { event.preventDefault(); focusPreviewPosition(box, box.selectionStart, box.selectionEnd, box.scrollTop); }
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const renderedBody = (
    <FootnoteRenderer
      content={content}
      preview
      onPreviewEdit={position => { if (area.current) focusPreviewPosition(area.current, position, position); }}
      onEditNote={target => apply(editPreviewNote(content, target))}
      indentMode="author"
      authorIndentMode={authorIndentMode}
      footnoteMode={footnoteMode}
      formatBody={formatReaderBody}
    />
  );

  const saveLabel =
    saveState === 'loading' ? '下書き読込中' :
    saveState === 'saving' ? '自動保存中…' :
    saveState === 'error' ? '自動保存できません' :
    '自動保存済み';

  return (
    <main className="flex min-h-screen w-full flex-col bg-gray-50 text-gray-900">
      <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-gray-300 bg-white px-4 py-2 md:px-6">
        <h1 className="min-w-0 flex-1 truncate text-base font-bold text-gray-800 md:text-lg">
          文章アリの穴NEO リアルタイム執筆環境
        </h1>
        <span className={`text-xs ${saveState === 'error' ? 'text-red-700' : 'text-gray-500'}`}>
          {saveLabel}
        </span>
        <button
          className="cursor-pointer rounded border border-gray-300 bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-200"
          onClick={() => setShowSettings((value) => !value)}
          type="button"
        >
          ⚙ 設定
        </button>
      </header>

      {showSettings && (
        <section className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-3 md:px-6">
          <div className="mx-auto grid max-w-6xl gap-3 lg:grid-cols-2">
            <div className="space-y-3 text-sm">
              <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <legend className="mb-1 font-bold text-gray-700">プレビュー</legend>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="preview-mode"
                    checked={previewMode === 'production'}
                    onChange={() => setPreviewMode('production')}
                  />
                  本番表示
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="preview-mode"
                    checked={previewMode === 'body'}
                    onChange={() => setPreviewMode('body')}
                  />
                  本文のみ
                </label>
              </fieldset>

              <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <legend className="mb-1 font-bold text-gray-700">本文の字下げ</legend>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="indent-mode"
                    checked={authorIndentMode !== 'jisage'}
                    onChange={() => setAuthorIndentMode('none')}
                  />
                  自動字下げなし
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="indent-mode"
                    checked={authorIndentMode === 'jisage'}
                    onChange={() => setAuthorIndentMode('jisage')}
                  />
                  自動字下げあり
                </label>
              </fieldset>

              <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <legend className="mb-1 font-bold text-gray-700">脚注クリック動作</legend>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="footnote-mode"
                    checked={footnoteMode === 'scroll'}
                    onChange={() => handleFootnoteModeChange('scroll')}
                  />
                  スクロール
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="footnote-mode"
                    checked={footnoteMode === 'tooltip'}
                    onChange={() => handleFootnoteModeChange('tooltip')}
                  />
                  ツールチップ
                </label>
              </fieldset>
            </div>

            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <input
                className="rounded border border-gray-300 bg-white px-3 py-2"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="タイトル（本番表示用・任意）"
              />
              <input
                className="rounded border border-gray-300 bg-white px-3 py-2"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="副題（任意）"
              />
              <input
                className="rounded border border-gray-300 bg-white px-3 py-2"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="作者名（任意）"
              />
              <input
                className="rounded border border-gray-300 bg-white px-3 py-2"
                value={authorMessage}
                onChange={(e) => setAuthorMessage(e.target.value)}
                placeholder="作者メッセージ（任意）"
              />
            </div>
          </div>

          <div className="mx-auto mt-3 flex max-w-6xl justify-end">
            <button
              type="button"
              onClick={clearDraft}
              className="cursor-pointer rounded border border-red-300 bg-white px-3 py-1 text-xs text-red-700 hover:bg-red-50"
            >
              下書きを消去
            </button>
          </div>
        </section>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <section className="flex min-h-[42vh] min-w-0 flex-1 flex-col border-b border-gray-300 bg-white lg:min-h-0 lg:w-1/2 lg:border-b-0 lg:border-r">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-gray-200 bg-gray-100 px-4 py-2 text-xs text-gray-600">
            <strong className="text-gray-700">原稿</strong>
            <span>文字数 {bodyCharacters.toLocaleString()}（空白・改行除く）</span>
            <span>入力 {content.length.toLocaleString()}</span>
            <span>原稿用紙 {manuscriptPages || '0枚'}</span>
          </div>
          <AnnotationTools area={area} apply={apply} hint={hint} setHint={setHint}>
          <ManuscriptEditor ref={editor} area={area} value={content} apply={apply} setHint={setHint}>
          <textarea
            ref={area}
            aria-label="本文"
            className="min-h-0 flex-1 resize-none p-5 font-mono text-sm leading-7 text-gray-800 focus:outline-none md:p-6"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="ここに本文を入力してください..."
            spellCheck={false}
          />
          </ManuscriptEditor>
          </AnnotationTools>
        </section>

        <section className="flex min-h-[42vh] min-w-0 flex-1 flex-col bg-white lg:min-h-0 lg:w-1/2">
          <div className="shrink-0 border-b border-gray-200 bg-gray-100 px-4 py-2 text-xs font-bold uppercase tracking-wide text-gray-500">
            {previewMode === 'production' ? 'Production Preview' : 'Realtime Preview'}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-white p-3 md:p-6">
            {previewMode === 'production' ? (
              <div className="production-preview-shell">
                <table className="article-table">
                  <tbody>
                    <tr>
                      <td className={title.trim() ? 'article-title' : 'article-title article-subtitle-empty'}>
                        {title.trim() || '（タイトル未入力）'}
                      </td>
                    </tr>
                    {manuscriptPages && (
                      <tr>
                        <td className="article-page-count">{manuscriptPages}</td>
                      </tr>
                    )}
                    {subtitle.trim() && (
                      <tr>
                        <td className="article-subtitle">{subtitle.trim()}</td>
                      </tr>
                    )}
                    <tr>
                      <td className="article-body">{renderedBody}</td>
                    </tr>
                  </tbody>
                </table>
                <div className="article-date">{previewDate} 公開（予定）</div>
                <div className="article-author">
                  <b>■作者</b>
                  <div className="article-author-value">{author.trim() || '名無し'}</div>
                  {authorMessage.trim() && (
                    <>
                      <b className="article-message-heading">■メッセージ</b>
                      <div className="article-author-value whitespace-pre-wrap">{authorMessage.trim()}</div>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="article-body">{renderedBody}</div>
            )}
              <button type="button" className="preview-return-footer" onClick={() => {
                const box = area.current;
                if (box) focusPreviewPosition(box, box.selectionStart, box.selectionEnd, box.scrollTop);
              }}>← 編集に戻る</button>
          </div>
        </section>
      </div>
    </main>
  );
}

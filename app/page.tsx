'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnnotationTools, editPreviewNote, type Revision } from '@/components/AnnotationTools';
import { ManuscriptEditor, type EditorHandle } from '@/components/ManuscriptEditor';
import { FootnoteRenderer, FootnoteMode } from '@/components/FootnoteRenderer';
import { ArticleProof, ProofSelector, ProofToggle, countedManuscript, type ProofWidth } from '@/components/ArticleLayout';
import { NearbyPreview } from '@/components/NearbyPreview';
import { PreviewReturnButton } from '@/components/PreviewReturnButton';
import { focusPreviewPosition, usePreviewReturn } from '@/components/usePreviewReturn';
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

本文を入力すると、プレビューに本番と同じ脚注・日本語組版が反映されます。
自動字下げを有効にすると、本番と同じ規則で段落字下げを確認できます。

脚注の例です[^1]。

[^1]: 脚注本文です。
`;

export default function Home() {
  const area = useRef<HTMLTextAreaElement>(null);
  const editor = useRef<EditorHandle>(null);
  const [hint, setHint] = useState('');
  const edited = useRef(false);
  const changes = useRef(0);
  const [editRevision,setRevision] = useState(0);
  const markEdited = () => {
    edited.current=true;
    changes.current++;
    setRevision(changes.current);
  };
  const apply = (revision: Revision) => {
    const scroll = area.current?.scrollTop ?? 0;
    if(revision.text!==content) markEdited();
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

  const counted = useMemo(()=>countedManuscript(content),[content]);
  const bodyCharacters = useMemo(() => countBodyCharacters(counted), [counted]);
  const manuscriptPages = useMemo(() => formatManuscriptPages(counted), [counted]);

  const [preview,setPreview] = useState(false);
  const [layout,setLayout] = useState<ProofWidth>('auto');
  const [split,setSplit] = useState(true);
  const [wide,setWide] = useState(false);
  useEffect(()=>{
    const media=matchMedia('(min-width:1024px)');
    const update=()=>setWide(media.matches);
    update();
    media.addEventListener('change',update);
    return ()=>media.removeEventListener('change',update);
  },[]);
  const proof = usePreviewReturn(area,preview,()=>setPreview(true));
  const open = () => { proof.capture(); setPreview(true); };

  const back = (offset?:number,index?:number) => {
    if (preview) { proof.returnAt(offset,index); setPreview(false); }
    else if (area.current) {
      const box=area.current;
      focusPreviewPosition(box,offset??box.selectionStart,offset??box.selectionEnd,offset===undefined?box.scrollTop:-1);
    }
  };

  // Never seed storage on mount. An unreadable or replaced draft must survive.
  const baseline = useRef<string|null|undefined>(undefined);
  const [unsupported,setUnsupported]=useState(false);
  const [conflict,setConflict] = useState(false);
  useEffect(() => {
    try {
      const savedFootnoteMode = localStorage.getItem(FOOTNOTE_MODE_KEY);
      if (savedFootnoteMode === 'tooltip' || savedFootnoteMode === 'scroll') {
        setFootnoteMode(savedFootnoteMode);
      }

      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw !== null) {
        const draft = JSON.parse(raw) as Partial<EditorDraft>;
        if (typeof draft.content !== 'string' ||
            [draft.title,draft.subtitle,draft.author,draft.authorMessage].some(v=>v!==undefined && typeof v!=='string') ||
            (draft.authorIndentMode!==undefined && !['none','jisage','raw'].includes(draft.authorIndentMode)) ||
            (draft.previewMode!==undefined && !['body','production'].includes(draft.previewMode))) throw Error();
        setContent(draft.content);
        if (typeof draft.title === 'string') setTitle(draft.title);
        if (typeof draft.subtitle === 'string') setSubtitle(draft.subtitle);
        if (typeof draft.author === 'string') setAuthor(draft.author);
        if (typeof draft.authorMessage === 'string') setAuthorMessage(draft.authorMessage);
        if (draft.authorIndentMode === 'raw' || draft.authorIndentMode === 'none' || draft.authorIndentMode === 'jisage') {
          setAuthorIndentMode(draft.authorIndentMode);
        }
        if (draft.previewMode === 'body' || draft.previewMode === 'production') {
          setPreviewMode(draft.previewMode);
        }
      }
      setUnsupported(!navigator.locks);
      baseline.current = raw;
      setSaveState('saved');
    } catch {
      setSaveState('error');
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    const changed = (event:StorageEvent) => {
      if (event.key!==DRAFT_KEY && event.key!==null) return;
      try {
        if (event.storageArea===localStorage && localStorage.getItem(DRAFT_KEY)!==baseline.current) setConflict(true);
      } catch { setConflict(true); }
    };
    window.addEventListener('storage',changed);
    return ()=>window.removeEventListener('storage',changed);
  }, []);

  useEffect(() => {
    if (unsupported || !hydrated || !edited.current || baseline.current===undefined || conflict) return;
    let live=true;
    const draft:EditorDraft={title,subtitle,author,authorMessage,content,authorIndentMode,previewMode};
    const save = () => {
      if (!live || editRevision!==changes.current) return;
      try {
        if (localStorage.getItem(DRAFT_KEY)!==baseline.current) {setConflict(true);return;}
        const raw=JSON.stringify({...JSON.parse(baseline.current??'{}'),...draft});
        localStorage.setItem(DRAFT_KEY,raw);
        baseline.current=raw;
        edited.current=false;
        setSaveState('saved');
      } catch {setSaveState('error');}
    };
    setSaveState('saving');
    void navigator.locks.request(DRAFT_KEY,save).catch(()=>{if(live)setSaveState('error');});
    return ()=>{live=false;};
  }, [title,subtitle,author,authorMessage,content,authorIndentMode,previewMode,hydrated,conflict,editRevision,unsupported]);

  useEffect(()=>{
    const protect=(e:BeforeUnloadEvent)=>{if(edited.current){e.preventDefault();e.returnValue='';}};
    window.addEventListener('beforeunload',protect);
    return ()=>window.removeEventListener('beforeunload',protect);
  },[]);

  const handleFootnoteModeChange = (mode: FootnoteMode) => {
    setFootnoteMode(mode);
    try {
      localStorage.setItem(FOOTNOTE_MODE_KEY, mode);
    } catch {
      // The editor still works even when browser storage is unavailable.
    }
  };

  const clearDraft = async () => {
    if (!navigator.locks) return;
    const atConfirmation=changes.current;
    if (!window.confirm('入力中の原稿と保存済み下書きを消去しますか？')) return;
    const clear = () => {
      if (atConfirmation!==changes.current) return;
      if (edited.current || baseline.current===undefined || localStorage.getItem(DRAFT_KEY)!==baseline.current) {
        setConflict(true); return;
      }
      localStorage.removeItem(DRAFT_KEY);
      baseline.current=null;
      setTitle('');setSubtitle('');setAuthor('');setAuthorMessage('');setContent('');setHint('');
      setAuthorIndentMode('none');setSaveState('saved');
    };
    try { await navigator.locks.request(DRAFT_KEY,clear); }
    catch { setSaveState('error'); }
  };
  const options = {
    content, preview:true, indentMode:'author' as const, authorIndentMode, footnoteMode,
    previewPosition:preview ? proof.previewPosition : null,
    onPreviewEdit:back,
    onEditNote:(target:Parameters<typeof editPreviewNote>[1])=>{
      setPreview(false);
      apply(editPreviewNote(content,target));
    },
  };
  const saveLabel = unsupported ? '同時編集の保護に未対応です。自動保存できません' : conflict ? '別タブで変更されました。保存を停止中' :
    saveState==='error' ? '保存できません。原稿をコピーしてください' :
    saveState==='loading' ? '読込中' : saveState==='saving' ? '保存中…' : '端末に自動保存';
  return (
    <main className="studio draft-studio">
      <header className="commands">
        <strong>アリの穴 NEO</strong>
        <span role={unsupported||conflict||saveState==='error'?'alert':'status'}>{saveLabel}</span>
        {preview ? <ProofSelector layout={layout} setLayout={setLayout}/> : <>
          <button type="button" className="split-toggle" aria-pressed={split} onClick={()=>setSplit(!split)}>左右分割</button>
          <button type="button" aria-expanded={showSettings} onClick={()=>setShowSettings(!showSettings)}>設定</button>
        </>}
        <ProofToggle preview={preview} disabled={!hydrated} onToggle={()=>preview?back():open()}/>
      </header>
      {!hydrated ? <p>原稿を確認中…</p> : <>
      {!preview && showSettings && (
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
                    onChange={() => {markEdited(); setPreviewMode('production');}}
                  />
                  本番表示
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="preview-mode"
                    checked={previewMode === 'body'}
                    onChange={() => {markEdited(); setPreviewMode('body');}}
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
                    onChange={() => {markEdited(); setAuthorIndentMode('none');}}
                  />
                  自動字下げなし
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="indent-mode"
                    checked={authorIndentMode === 'jisage'}
                    onChange={() => {markEdited(); setAuthorIndentMode('jisage');}}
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
                onChange={(e) => {markEdited(); setTitle(e.target.value);}}
                placeholder="タイトル（本番表示用・任意）"
              />
              <input
                className="rounded border border-gray-300 bg-white px-3 py-2"
                value={subtitle}
                onChange={(e) => {markEdited(); setSubtitle(e.target.value);}}
                placeholder="副題（任意）"
              />
              <input
                className="rounded border border-gray-300 bg-white px-3 py-2"
                value={author}
                onChange={(e) => {markEdited(); setAuthor(e.target.value);}}
                placeholder="作者名（任意）"
              />
              <input
                className="rounded border border-gray-300 bg-white px-3 py-2"
                value={authorMessage}
                onChange={(e) => {markEdited(); setAuthorMessage(e.target.value);}}
                placeholder="作者メッセージ（任意）"
              />
            </div>
          </div>

          <div className="mx-auto mt-3 flex max-w-6xl justify-end">
            <button
              type="button"
              disabled={unsupported || conflict || saveState!=='saved'} onClick={clearDraft}
              className="cursor-pointer rounded border border-red-300 bg-white px-3 py-1 text-xs text-red-700 hover:bg-red-50"
            >
              下書きを消去
            </button>
          </div>
        </section>
      )}


      <div className={preview?'proofing':split?'writing split':'writing'}>
        {!preview && <section className="draft-editor">
          <div className="counter">原稿　{bodyCharacters.toLocaleString()}字　{manuscriptPages || '0枚'}</div>
          <AnnotationTools area={area} apply={apply} hint={hint} setHint={setHint}>
            <ManuscriptEditor ref={editor} area={area} value={content} apply={apply} setHint={setHint}>
              <textarea ref={area} aria-label="本文" value={content} spellCheck={false}
                placeholder="ここに本文を入力してください"
                onChange={e=>{markEdited();setContent(e.target.value);setHint('');}} />
            </ManuscriptEditor>
          </AnnotationTools>
          <NearbyPreview area={area} pointer={proof.pointer} onPreview={open}/>
        </section>}
        {(preview || (split && wide)) && <section className="proof-panel" aria-label="組版プレビュー">
          {previewMode==='production' ? <ArticleProof {...options} layout={preview?layout:'auto'}
            title={title || '（タイトル未入力）'} description={subtitle} /> :
            <div className="draft-proof" data-layout={preview?layout:'auto'}>
              <div className="site-shell proof-page"><div className="article-body"><FootnoteRenderer {...options} formatBody={formatReaderBody}/></div></div>
            </div>}
          {previewMode==='production' && (author || authorMessage) && <footer>
            <strong>{author || '名無し'}</strong><p>{authorMessage}</p>
          </footer>}
          <PreviewReturnButton footer onReturn={()=>back()}/>
        </section>}
      </div>
      </>}
    </main>
  );
}

'use client';

import { FileExports, FileInput } from '@/components/ManuscriptFile';
import type { Manuscript as EditorDraft } from '@/lib/manuscriptFile';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EditorPanel, EditorHelp, editorSample, AnnotationTools, editPreviewNote, type Revision } from '@/components/AnnotationTools';
import { manuscriptInput, WritingDisplay, ManuscriptEditor, type EditorHandle } from '@/components/ManuscriptEditor';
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
type SaveState = 'empty' | 'loading' | 'saving' | 'saved' | 'error';



function withLock(task:()=>void,controller=new AbortController()){
  const timer=setTimeout(()=>controller.abort(),4000);
  return navigator.locks.request(DRAFT_KEY,{signal:controller.signal},task).finally(()=>clearTimeout(timer));
}

export default function Home() {
  const area = useRef<HTMLTextAreaElement>(null);
  const editor = useRef<EditorHandle>(null);
  const [hint, setHint] = useState('');
  const edited = useRef(false);
  const changes = useRef(0);
  const [editRevision,setRevision] = useState(0);
  const [sample,setSample]=useState(false);
  const [welcome,setWelcome]=useState(false);
  const baseline = useRef<string|null|undefined>(undefined);
  const [unsupported,setUnsupported]=useState(false);
  const [unreadable,setUnreadable]=useState(false);
  const [conflict,setConflict] = useState(false);
  const [temporary,setTemporary]=useState(false);
  const [metadata,expand]=useState(false);
  const [clearError,setClearError]=useState(false);
  const changeSetting=()=>{if(!sample&&(baseline.current||edited.current))markEdited()};
  const markEdited = (meta=false) => {
    if(meta&&sample)setContent('');
    if(baseline.current!==undefined && !unsupported && !conflict) setSaveState('saving');
    setSample(false); setWelcome(false);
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
  const [content, setContent] = useState('');
  const [authorIndentMode, setAuthorIndentMode] = useState<AuthorIndentMode>('none');
  const [footnoteMode, setFootnoteMode] = useState<FootnoteMode>('scroll');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('production');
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
  useEffect(() => {
    try {
      if(new URLSearchParams(location.search).get('temporary')==='1'){
        setTemporary(true);setSaveState('empty');return;
      }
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
      if (raw===null) {
        const show=localStorage.getItem('ari_editor_intro_v1')!=='closed';
        setContent(editorSample); setSample(true); setWelcome(show);
      }
      setUnsupported(!navigator.locks);
      baseline.current = raw;
      setSaveState('saved');
    } catch {
      setUnreadable(true); setSaveState('error');
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if(new URLSearchParams(location.search).get('temporary')==='1')return;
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
    const controller=new AbortController();
    void withLock(save,controller).catch(()=>{if(live)setSaveState('error');});
    return ()=>{live=false;controller.abort();};
  }, [title,subtitle,author,authorMessage,content,authorIndentMode,previewMode,hydrated,conflict,editRevision,unsupported]);

  useEffect(()=>{
    const protect=(e:BeforeUnloadEvent)=>{if(edited.current){e.preventDefault();e.returnValue='';}};
    window.addEventListener('beforeunload',protect);
    return ()=>window.removeEventListener('beforeunload',protect);
  },[]);

  const handleFootnoteModeChange = (mode: FootnoteMode) => {
    setFootnoteMode(mode);
    if(temporary)return;
    try {
      localStorage.setItem(FOOTNOTE_MODE_KEY, mode);
    } catch {
      // The editor still works even when browser storage is unavailable.
    }
  };

  const clearDraft = async () => {
    if (temporary||!navigator.locks) return;
    const atConfirmation=changes.current;
    if (!window.confirm('入力中の原稿と保存済み下書きを消去しますか？')) return;
    const clear = () => {
      if (atConfirmation!==changes.current) return;
      if (edited.current || baseline.current===undefined || localStorage.getItem(DRAFT_KEY)!==baseline.current) {
        setConflict(true); return;
      }
      localStorage.removeItem(DRAFT_KEY);
      changes.current++;baseline.current=null;
      setTitle('');setSubtitle('');setAuthor('');setAuthorMessage('');setContent('');setHint('');
      setAuthorIndentMode('none');setSaveState('empty');
    };
    setClearError(false);
    try { await withLock(clear); }
    catch { setClearError(true); }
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
  const draft:EditorDraft={title,subtitle,author,authorMessage,content,authorIndentMode,previewMode};
  const exportsUI=<FileExports draft={draft}/>;
  const imports=useRef(0);
  useEffect(()=>()=>{imports.current++},[]);
  async function replaceDraft(next:EditorDraft,valid:()=>boolean){
    const at=changes.current, token=++imports.current;
    const replace=()=>{
      if(!valid() || at!==changes.current || token!==imports.current || !area.current?.isConnected)throw Error();
      if(!temporary){
        if(edited.current||baseline.current===undefined||localStorage.getItem(DRAFT_KEY)!==baseline.current)throw Error();
        const raw=JSON.stringify(next);
        localStorage.setItem(DRAFT_KEY,raw);
        baseline.current=raw;
        setSaveState('saved');
      }
      changes.current++;edited.current=temporary;
      setSample(false);setWelcome(false);setHint('');
      setContent(next.content);setTitle(next.title);setSubtitle(next.subtitle);setAuthor(next.author);
      setAuthorMessage(next.authorMessage);setAuthorIndentMode(next.authorIndentMode);setPreviewMode(next.previewMode);
      requestAnimationFrame(()=>area.current?.focus());
    };
    if(temporary)replace();else await withLock(replace);
  }
  // Only settle the success label after a typing burst. Never defer writes or errors.
  const [notifiedRevision, setNotifiedRevision] = useState(0);
  useEffect(() => {
    if (saveState !== 'saved' || notifiedRevision === editRevision) return;
    const timer = window.setTimeout(() => setNotifiedRevision(editRevision), 500);
    return () => window.clearTimeout(timer);
  }, [saveState, editRevision, notifiedRevision]);
  const saving = saveState === 'saving' || (saveState === 'saved' && notifiedRevision !== editRevision);
  const failed=unsupported || conflict || saveState==='error';
  const saveLabel = temporary?'一時編集 · 保存なし':unreadable ? '保存原稿を読み込めません。自動保存を停止中' : unsupported ? '同時編集の保護に未対応です。自動保存できません' :
    conflict ? '別タブで変更されました。保存を停止中' :
    saveState==='error' ? '保存できません。原稿をコピーしてください' :
    !hydrated ? '原稿を読み込み中' : sample ? 'サンプル原稿' :
    saving ? '保存中…' : saveState==='empty' ? '未入力' : '✓ この端末に保存済み';
  const dismiss = () => {
    setWelcome(false);
    try {localStorage.setItem('ari_editor_intro_v1','closed');} catch { /* Dismiss for this visit. */ }
  };
  const blank = () => {
    if(!sample) return;
    changes.current++;dismiss(); setSample(false); setContent(''); setHint(''); setSaveState('empty');
    requestAnimationFrame(()=>area.current?.focus());
  };
  return (
    <WritingDisplay preferences={!hydrated || temporary?undefined:displayPreferences}>
    <main className="studio draft-studio" aria-labelledby="editor-title">
      <h1 id="editor-title" className="sr-only">原稿エディタ</h1>
      {hydrated && <a href={preview?'#proof-title':'#editor-body'} className="editor-skip" tabIndex={0} onClick={event=>{
        event.preventDefault();
        const target=preview?document.getElementById('proof-title'):area.current;
        target?.focus({preventScroll:true});
        target?.scrollIntoView({block:'center'});
      }}>{preview?'プレビューへスキップ':'本文へスキップ'}</a>}
      <header className="commands">
        <strong>アリの穴 NEO</strong>
        <span className="save-label" aria-atomic="true" data-loading={!hydrated || undefined} role={failed?"alert":"status"} aria-live={failed?"assertive":saving?"off":"polite"}><span>{saveLabel}</span>{!failed&&!sample&&!temporary&&!saving&&saveState==="saved"&&"（ブラウザ内）"}</span>
        {hydrated&&<EditorPanel label="保存先">
          <p>{temporary?'このタブを閉じると入力は消えます。閉じる前に書き出してください。':'原稿はこのブラウザに平文で1件保存します。サイトデータを消すと失われます。同じサイトの別アプリや共用端末の利用者から読める場合があります。'}</p>
          {!failed&&<p>編集中は本文のすぐ下から書き出せます。</p>}
          {preview&&!failed&&exportsUI}
          {!temporary&&<a className="temporary-link" href="?temporary=1" target="_blank" rel="noreferrer">一時編集を開く（別タブ・保存なし）</a>}
        </EditorPanel>}
        <EditorHelp mode="local" area={area} preview={preview}/>
        {preview ? <ProofSelector layout={layout} setLayout={setLayout}/> : <>
          <button type="button" className="split-toggle" aria-pressed={split} onClick={()=>setSplit(!split)}>左右分割</button>
          {hydrated && <EditorPanel label="設定">
              <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <legend className="mb-1 font-bold text-gray-700">プレビュー</legend>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="preview-mode"
                    checked={previewMode === 'production'}
                    onChange={() => {changeSetting(); setPreviewMode('production');}}
                  />
                  本番表示
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="preview-mode"
                    checked={previewMode === 'body'}
                    onChange={() => {changeSetting(); setPreviewMode('body');}}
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
                    onChange={() => {changeSetting(); setAuthorIndentMode('none');}}
                  />
                  自動字下げなし
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    name="indent-mode"
                    checked={authorIndentMode === 'jisage'}
                    onChange={() => {changeSetting(); setAuthorIndentMode('jisage');}}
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

            {!temporary&&<a href="?temporary=1" target="_blank" rel="noreferrer">一時編集を開く（別タブ・保存なし）</a>}
            <button type="button" className="erase"
              disabled={temporary || failed || sample || saveState!=='saved'} onClick={clearDraft}>下書きを消去</button>
            {clearError&&<p role="alert">消去できませんでした。保存原稿を確認してください。</p>}
          </EditorPanel>}
        </>}
        <ProofToggle preview={preview} disabled={!hydrated} onToggle={()=>preview?back():open()}/>
      </header>
      {!hydrated ? null : <>
      {failed && <section className="save-warning">
        {saveState==="error"&&!unsupported&&!unreadable&&!conflict&&editRevision>0&&<button type="button" onClick={()=>markEdited()}>保存を再試行</button>}
        <strong>{unreadable?'元の保存データを残しています。書き出せるのは画面上の入力だけです。':'この画面を閉じる前に、手元の入力を退避してください。'}</strong>
        {exportsUI}
        <button type="button" onClick={()=>document.querySelector<HTMLButtonElement>('.commands .editor-help .editor-launch')?.click()}>対処方法</button>
      </section>}
      {sample && !preview && <aside className="intro">
        <strong>{failed?'サンプルを表示中です。':'タイトルなどの入力で例文が消えます。'}</strong>
        {welcome && <div>
          <p>{!failed && 'このブラウザに平文で1件保存。'}Ariの新規投稿には原稿JSONを使えます。</p>

          <a className="temporary-link" href="?temporary=1" target="_blank" rel="noreferrer">一時編集を開く（保存なし）</a>
          <button type="button" onClick={()=>{dismiss();area.current?.focus();}}>案内を閉じる</button></div>}
        <button type="button" onClick={blank}>白紙から始める</button>
      </aside>}
      <div className={preview?'proofing':split?'writing split':'writing'}>
        {!preview && <section className="draft-editor" aria-labelledby="writing-title">
          <h2 id="writing-title" className="sr-only">原稿の編集</h2>
          <label className="title-row">タイトル<input {...manuscriptInput} value={title} placeholder={sample?"最初の読者（例）":"タイトルを入力"} onChange={e=>{markEdited(true);setTitle(e.target.value);}}/></label>
          <div className="info-row"><details className="metadata" open={metadata} onToggle={e=>expand(e.currentTarget.open)}>
            <summary>原稿情報{subtitle||author||authorMessage?'（設定あり）':''}</summary>
            <label>副題<input {...manuscriptInput} value={subtitle} onChange={e=>{markEdited(true);setSubtitle(e.target.value);}}/></label>
            <label>作者名<input {...manuscriptInput} value={author} onChange={e=>{markEdited(true);setAuthor(e.target.value);}}/></label>
            <label>作者メッセージ<textarea aria-label="作者メッセージ" rows={3} className="manuscript-message" {...manuscriptInput} value={authorMessage} onChange={e=>{markEdited(true);setAuthorMessage(e.target.value);}}/></label>
            {!failed && <>
              <FileInput draft={draft} disabled={saveState==='saving'} apply={replaceDraft}
                notice={temporary?'このタブの入力を置き換えます。':'このブラウザの保存原稿も置き換えます。'}/>
              </>}
          </details>
          <div className="counter">原稿　{bodyCharacters.toLocaleString()}字　{manuscriptPages || '0枚'}</div></div>
          <AnnotationTools area={area} apply={apply} hint={hint} setHint={setHint}>
            <ManuscriptEditor ref={editor} area={area} value={content} apply={apply} setHint={setHint}>
              <textarea {...manuscriptInput} ref={area} id="editor-body" aria-label="本文" aria-describedby="annotation-hint" value={content}
                placeholder="ここに本文を入力してください"
                onChange={e=>{markEdited();setContent(e.target.value);setHint('');}} />
            </ManuscriptEditor>
            {!failed&&exportsUI}
          </AnnotationTools>
          <NearbyPreview area={area} pointer={proof.pointer} onPreview={open}/>
        </section>}
        {(preview || (split && wide)) && <section className="proof-panel" aria-labelledby="proof-title">
          <h2 id="proof-title" tabIndex={-1} className="sr-only">組版プレビュー</h2>
          {previewMode==='production' ? <ArticleProof {...options} layout={preview?layout:'auto'}
            title={title || (sample?'最初の読者':'（タイトル未入力）')} description={subtitle} /> :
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
    </WritingDisplay>
  );
}

function displayPreferences(value?:string) {
  const key='ari-space-display-v1';
  if(value===undefined) return window.localStorage.getItem(key);
  window.localStorage.setItem(key,value);
  return null;
}

'use client';

import React, { useState } from 'react';

function extractDevPrompt(fullText: string): string {
  // ざっくり「### 開発プロンプト」以降を抜き出す簡易パーサー
  const marker = '### 開発プロンプト';
  const idx = fullText.indexOf(marker);
  if (idx === -1) {
    return ''; // 見つからなければ何もしない
  }

  const after = fullText.slice(idx + marker.length);

  // もし次の大きな見出しがあれば、そこまでを取り出す
  const nextHeaderIdx = after.indexOf('### ');
  const devPart = nextHeaderIdx === -1 ? after : after.slice(0, nextHeaderIdx);

  return devPart.trim();
}

export default function Home() {
  // Step1 用
  const [idea, setIdea] = useState('');
  const [specText, setSpecText] = useState('');
  const [specError, setSpecError] = useState<string | null>(null);
  const [isLoadingSpec, setIsLoadingSpec] = useState(false);

  // Step2 用（タスク生成）
  const [devPrompt, setDevPrompt] = useState('');
  const [tasksText, setTasksText] = useState('');
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);

  // コード編集チャット用
  const [chatInput, setChatInput] = useState('');
  const [chatLog, setChatLog] = useState<string[]>([]);
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);

  // プレビュー iframe のリロードトリガー
  const [previewKey, setPreviewKey] = useState(0);

  // ---------- Step1: 仕様＆開発プロンプト生成 ----------
  const handleGenerateSpec = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idea.trim()) return;

    setIsLoadingSpec(true);
    setSpecError(null);
    setSpecText('');
    setTasksText(''); // 前のタスク結果はクリア

    try {
      const res = await fetch('/api/generate-spec', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ idea }),
      });

      const data = await res.json();

      if (!res.ok) {
        console.error('Spec API error:', data);
        const msg =
          (data.error || '仕様生成中にエラーが発生しました') +
          (data.detail ? `\n\n詳細:\n${data.detail}` : '');
        setSpecError(msg);
      } else {
        const text = data.specText ?? '';
        setSpecText(text);

        // 仕様の中から「### 開発プロンプト」だけ抜き出して Step2 に自動反映
        const extracted = extractDevPrompt(text);
        if (extracted) {
          setDevPrompt(extracted);
        }
      }
    } catch (err) {
      console.error(err);
      setSpecError('仕様生成APIとの通信エラーが発生しました');
    } finally {
      setIsLoadingSpec(false);
    }
  };

  // ---------- Step2: 実装タスク生成 ----------
  const handleGenerateTasks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devPrompt.trim()) return;

    setIsLoadingTasks(true);
    setTasksError(null);
    setTasksText('');

    try {
      const res = await fetch('/api/generate-tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ devPrompt }),
      });

      // 生テキストで受け取る（JSONじゃない可能性も見るため）
      const text = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(text);
      } catch {
        // JSON じゃなければ（NextのエラーページHTMLなど）、data は null のまま
      }

      if (!res.ok) {
        console.error('Tasks API error:', text);
        const msg =
          'タスク生成APIでエラーが発生しました。\n\n' +
          `HTTP Status: ${res.status}\n\n` +
          'レスポンス内容:\n' +
          text;
        setTasksError(msg);
        return;
      }

      if (!data || typeof data !== 'object') {
        setTasksError(
          '予期しないレスポンス形式です。\n\nレスポンス内容:\n' + text,
        );
        return;
      }

      setTasksText(data.tasksText ?? '');
    } catch (err) {
      console.error(err);
      setTasksError('タスク生成APIとの通信エラーが発生しました（fetch失敗）');
    } finally {
      setIsLoadingTasks(false);
    }
  };

  // ---------- Step2: コード編集チャット（/api/build-ui 経由で /preview を書き換え） ----------
  const handleBuildChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const userMsg = chatInput.trim();
    if (!userMsg) return;

    setIsBuilding(true);
    setBuildError(null);

    try {
      const res = await fetch('/api/build-ui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          devPrompt,
          message: userMsg,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        console.error('build-ui error:', data);
        setBuildError(
          (data.error || 'UI生成APIでエラーが発生しました') +
          (data.detail ? `\n\n詳細:\n${JSON.stringify(data.detail)}` : ''),
        );
      } else {
        setChatLog((prev) => [
          ...prev,
          `You: ${userMsg}`,
          `AI: ${data.replyText ?? 'プレビューのコードを更新しました。/preview を確認してください。'}`,
        ]);
        setChatInput('');

        // プレビュー再読み込み用に key を更新
        setPreviewKey((prev) => prev + 1);
      }
    } catch (err) {
      console.error(err);
      setBuildError('UI生成APIとの通信エラーが発生しました');
    } finally {
      setIsBuilding(false);
    }
  };

  // ---------- プレビュー初期化 ----------
  const handleResetPreview = async () => {
    try {
      const res = await fetch('/api/reset-preview', {
        method: 'POST',
      });

      if (!res.ok) {
        console.error('reset-preview error:', await res.text());
        return;
      }

      // プレビューをリロード
      setPreviewKey((prev) => prev + 1);

      // チャットログにも一言残す
      setChatLog((prev) => [
        ...prev,
        'System: プレビューを初期状態にリセットしました。',
      ]);
    } catch (err) {
      console.error('reset-preview fetch error:', err);
    }
  };

  return (
    <main className="h-screen bg-slate-950 text-slate-50">
      <div className="mx-auto flex h-full max-w-6xl flex-col px-4 py-4">
        {/* ヘッダー */}
        <header className="mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              AI Product Builder
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              アイディアを入力すると、AIがプロダクト仕様と開発プロンプトを生成し、
              コード編集までサポートします。
            </p>
          </div>
          <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">
            v0.2 – In-app Builder
          </span>
        </header>

        {/* メイン領域：左プレビュー / 右コントロール */}
        <div className="flex flex-1 gap-4 overflow-hidden">
          {/* 左：プレビュー（約 3/4） */}
          <section className="flex-[3] rounded-2xl border border-slate-800 bg-slate-900/60">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-xs text-slate-300">
              <span className="font-medium">Preview (/preview)</span>
              <button
                type="button"
                onClick={() => setPreviewKey((prev) => prev + 1)}
                className="rounded border border-slate-600 px-2 py-1 text-[11px] hover:border-slate-400"
              >
                手動でリロード
              </button>
            </div>
            <div className="h-[calc(100%-32px)]">
              <iframe
                key={previewKey}
                src="/preview"
                className="h-full w-full border-0"
              />
            </div>
          </section>

          {/* 右：Step1 / Step2 / チャット（約 1/4〜1/3） */}
          <section className="flex-[2] rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex h-full flex-col gap-4 overflow-y-auto">
              {/* Step1 */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <h2 className="text-sm font-semibold">
                  Step 1. プロダクトアイディアを入力
                </h2>
                <p className="mt-1 text-[11px] text-slate-400">
                  AIがコンセプト / 競合分析 / 差別化要素 / 仕様 /
                  技術スタック / 開発プロンプトまでまとめます。
                </p>

                <form
                  onSubmit={handleGenerateSpec}
                  className="mt-3 space-y-2"
                >
                  <textarea
                    className="w-full rounded-lg border border-slate-700 bg-slate-950/60 p-2 text-xs outline-none ring-0 focus:border-sky-500"
                    rows={4}
                    value={idea}
                    onChange={(e) => setIdea(e.target.value)}
                    placeholder="例：AIエージェントが、転職エージェントのように候補者の希望を聞きながらプロダクト開発を自動で設計してくれるサービス…"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
                    disabled={!idea.trim() || isLoadingSpec}
                  >
                    {isLoadingSpec
                      ? 'AIが仕様を作成中…'
                      : 'AIに仕様作成を依頼する'}
                  </button>
                </form>

                <div className="mt-2 space-y-1">
                  {specError && (
                    <p className="text-[11px] text-red-400 whitespace-pre-wrap">
                      {specError}
                    </p>
                  )}
                  {specText && (
                    <div className="max-h-32 overflow-y-auto rounded border border-slate-800 bg-slate-950/60 p-2 text-[11px] leading-relaxed text-slate-100 whitespace-pre-wrap">
                      {specText}
                    </div>
                  )}
                </div>
              </div>

              {/* Step2: タスク生成 */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <h2 className="text-sm font-semibold">
                  Step 2. 開発プロンプトから実装タスクを作成
                </h2>
                <p className="mt-1 text-[11px] text-slate-400">
                  Step1で作った「開発プロンプト」を貼り付けると、
                  API設計や画面単位のタスクに分解します。
                </p>

                <form
                  onSubmit={handleGenerateTasks}
                  className="mt-3 space-y-2"
                >
                  <textarea
                    className="w-full rounded-lg border border-slate-700 bg-slate-950/60 p-2 text-xs outline-none ring-0 focus:border-sky-500"
                    rows={4}
                    value={devPrompt}
                    onChange={(e) => setDevPrompt(e.target.value)}
                    placeholder="ここに開発プロンプトを貼り付け（または自分で書く）"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                    disabled={!devPrompt.trim() || isLoadingTasks}
                  >
                    {isLoadingTasks
                      ? 'AIが実装タスクを作成中…'
                      : 'AIに実装タスクを作らせる'}
                  </button>
                </form>

                <div className="mt-2 space-y-1">
                  {tasksError && (
                    <p className="text-[11px] text-red-400 whitespace-pre-wrap">
                      {tasksError}
                    </p>
                  )}
                  {tasksText && (
                    <div className="max-h-24 overflow-y-auto rounded border border-slate-800 bg-slate-950/60 p-2 text-[11px] leading-relaxed text-slate-100 whitespace-pre-wrap">
                      {tasksText}
                    </div>
                  )}
                </div>
              </div>

              {/* コード編集チャット */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <h2 className="text-sm font-semibold">
                  Step 3. コード編集チャット（/preview をAIが書き換え）
                </h2>
                <p className="mt-1 text-[11px] text-slate-400">
                  例：「ヒーローセクションを追加」「ボタンを緑色に」
                  「カードを3列レイアウトに」などと指示すると、
                  /preview のコードをAIが書き換えます。
                </p>

                <form onSubmit={handleBuildChat} className="mt-3 space-y-2">
                  <textarea
                    className="w-full rounded-lg border border-slate-700 bg-slate-900/80 p-2 text-xs outline-none ring-0 focus:border-emerald-500"
                    rows={3}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="××に〇〇な機能を追加して、など"
                  />
                  <button
                    type="submit"
                    disabled={isBuilding || !chatInput.trim()}
                    className="w-full rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                  >
                    {isBuilding
                      ? 'AI がコードを編集中…'
                      : 'AI に UI 変更を依頼する'}
                  </button>
                </form>

                {/* ★ 初期化ボタン */}
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleResetPreview}
                    className="rounded border border-slate-600 px-2 py-1 text-[11px] text-slate-200 hover:border-slate-400"
                  >
                    プレビューを初期状態に戻す
                  </button>
                </div>

                {buildError && (
                  <p className="mt-2 text-[11px] text-red-400 whitespace-pre-wrap">
                    {buildError}
                  </p>
                )}

                {chatLog.length > 0 && (
                  <div className="mt-2 max-h-32 overflow-y-auto rounded-md bg-slate-900/80 p-2 text-[11px] leading-relaxed text-slate-200">
                    {chatLog.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
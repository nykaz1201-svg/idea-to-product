import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

const PREVIEW_FILE_PATH = path.join(
    process.cwd(),
    'src',
    'app',
    'preview',
    'page.tsx'
);

// 初期状態のプレビュー用コンポーネント
const DEFAULT_PREVIEW_CODE = `\
'use client';

export default function PreviewPage() {
  return (
    <main className="min-h-screen bg-slate-900 text-slate-50 flex items-center justify-center">
      <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-8 text-center space-y-3">
        <h1 className="text-2xl font-bold">AI プレビュー（初期状態）</h1>
        <p className="text-sm text-slate-300">
          ここは AI が編集する React コンポーネントです。
        </p>
        <p className="text-xs text-slate-400">
          右側の「コード編集チャット」から指示すると、この画面が書き換わります。
        </p>
      </div>
    </main>
  );
}
`;

export async function POST() {
    try {
        await fs.writeFile(PREVIEW_FILE_PATH, DEFAULT_PREVIEW_CODE, 'utf8');
        return NextResponse.json({ ok: true });
    } catch (err) {
        console.error('reset-preview エラー:', err);
        return NextResponse.json(
            { ok: false, error: String(err) },
            { status: 500 }
        );
    }
}
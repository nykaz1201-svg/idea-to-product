'use client';

export default function PreviewPage() {
    return (
        <main className="min-h-screen bg-slate-900 text-slate-50 flex items-center justify-center">
            <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-8 text-center">
                <h1 className="text-2xl font-bold mb-4">AI プレビュー</h1>
                <p className="text-sm text-slate-300">
                    ここは AI が編集する React コンポーネントです。
                </p>
            </div>
        </main>
    );
}
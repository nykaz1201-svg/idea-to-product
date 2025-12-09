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

// 必要なら明示してもOK（テストで fs が動いていたので必須ではない）
export const runtime = 'nodejs';

/**
 * フロントの Step2 下部チャットから呼ばれるAPI。
 * devPrompt（開発プロンプト）と message（チャット指示）を元に、
 * src/app/preview/page.tsx 全体のコードを書き換える。
 */
export async function POST(req: Request) {
  try {
    const { devPrompt, message } = (await req.json()) as {
      devPrompt?: string;
      message?: string;
    };

    if (!message || !message.trim()) {
      return NextResponse.json(
        { error: 'message が空です' },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OPENAI_API_KEY is not set' },
        { status: 500 }
      );
    }

    // 1. 現在の preview/page.tsx を読み込む
    let currentCode: string;
    try {
      currentCode = await fs.readFile(PREVIEW_FILE_PATH, 'utf8');
    } catch (err) {
      console.error('既存 preview/page.tsx 読み込みエラー:', err);
      return NextResponse.json(
        {
          error: 'preview/page.tsx を読み込めませんでした',
          detail: String(err),
        },
        { status: 500 }
      );
    }

    // 2. OpenAI に「書き換えコード」を生成させる
    const systemPrompt = `
あなたは熟練した React / Next.js エンジニアです。
与えられたファイル src/app/preview/page.tsx の全文を、指示に従って安全に書き換えてください。

厳守ルール:
- ファイル全体を TypeScript (TSX) で出力すること
- default export は必ず "PreviewPage" という React 関数コンポーネントにすること
- Next.js App Router 用ページとして有効なコードにすること
- 'use client'; が必要な場合は先頭に含めること
- 余計な説明文やマークダウン(\`\`\`)は一切出さず、「コードだけ」をそのまま返すこと
`.trim();

    const userPrompt = `
[コンテキスト: 開発プロンプト]
${devPrompt ?? '(開発プロンプトなし)'}

[コンテキスト: 現在の src/app/preview/page.tsx]
\`\`\`tsx
${currentCode}
\`\`\`

[ユーザーの要望]
${message}

上記の要望を満たすように、src/app/preview/page.tsx 全体を書き換えたコードを返してください。
`.trim();

    const openaiRes = await fetch(
      'https://api.openai.com/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini', // ここは手持ちのプランに合わせて変更OK
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.3,
        }),
      }
    );

    const openaiJson = await openaiRes.json();

    if (!openaiRes.ok) {
      console.error('OpenAI error:', openaiJson);
      // quota 切れなどもここに出る
      return NextResponse.json(
        {
          error: 'OpenAI API 呼び出しでエラーが発生しました',
          detail: openaiJson,
        },
        { status: 500 }
      );
    }

    let content: string | undefined =
      openaiJson?.choices?.[0]?.message?.content;

    if (!content || !content.trim()) {
      return NextResponse.json(
        {
          error: 'OpenAI から有効なコードが返ってきませんでした',
          detail: openaiJson,
        },
        { status: 500 }
      );
    }

    // 3. もし ``` で囲まれていれば中身だけ抜き出す
    let newCode = content.trim();
    const fencedMatch = newCode.match(
      /```(?:tsx|typescript|jsx|javascript)?\s*([\s\S]*?)```/
    );
    if (fencedMatch) {
      newCode = fencedMatch[1].trim();
    }

    // 念のため、中身が何もなければエラー
    if (!newCode) {
      return NextResponse.json(
        {
          error: '生成されたコードが空でした',
          detail: content,
        },
        { status: 500 }
      );
    }

    // 4. ファイルを書き換え
    try {
      await fs.writeFile(PREVIEW_FILE_PATH, newCode, 'utf8');
    } catch (err) {
      console.error('preview/page.tsx 書き込みエラー:', err);
      return NextResponse.json(
        {
          error: 'preview/page.tsx の書き込みに失敗しました',
          detail: String(err),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      replyText:
        'プレビューのコードを更新しました。/preview を開き直して確認してください。',
    });
  } catch (err) {
    console.error('build-ui 予期せぬエラー:', err);
    return NextResponse.json(
      { error: '予期せぬエラーが発生しました', detail: String(err) },
      { status: 500 }
    );
  }
}
import { NextResponse } from 'next/server';

// 動作確認用（ブラウザで /api/generate-tasks を叩く）
export async function GET() {
    return NextResponse.json({ message: 'generate-tasks API is alive' });
}

// 開発プロンプトから実装タスクを生成
export async function POST(req: Request) {
    try {
        const { devPrompt } = await req.json();

        if (!devPrompt || typeof devPrompt !== 'string') {
            return NextResponse.json(
                { error: 'devPrompt is required' },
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

        const openaiRes = await fetch(
            'https://api.openai.com/v1/chat/completions',
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${apiKey}`,
                },
                body: JSON.stringify({
                    model: 'gpt-4o-mini',
                    messages: [
                        {
                            role: 'system',
                            content:
                                'あなたはシニアフルスタックエンジニア兼テックリードです。' +
                                '与えられた「開発プロンプト」をもとに、実装のためのタスク一覧を' +
                                '箇条書きで日本語で出力してください。' +
                                'フロントエンド / バックエンド / インフラ / その他 のカテゴリごとに分類し、' +
                                '各タスクは具体的な作業内容レベルまで分解してください。',
                        },
                        {
                            role: 'user',
                            content: `開発プロンプト:\n${devPrompt}`,
                        },
                    ],
                    temperature: 0.5,
                }),
            }
        );

        const errorText = !openaiRes.ok ? await openaiRes.text() : null;

        if (!openaiRes.ok) {
            console.error('OpenAI API error (tasks):', errorText);
            return NextResponse.json(
                {
                    error: 'Failed to call OpenAI API (tasks)',
                    detail: errorText,
                },
                { status: 500 }
            );
        }

        const data = await openaiRes.json();
        const content =
            data.choices?.[0]?.message?.content ??
            'AIからのタスク出力を読み取れませんでした。';

        return NextResponse.json({ tasksText: content });
    } catch (err) {
        console.error('Server error in /api/generate-tasks:', err);
        return NextResponse.json(
            { error: 'Server error in generate-tasks API' },
            { status: 500 }
        );
    }
}
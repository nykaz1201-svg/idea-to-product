import { NextResponse } from 'next/server';

// /api/generate-spec をブラウザで叩いたとき用
export async function GET() {
    return NextResponse.json({ message: 'generate-spec API is alive' });
}

export async function POST(req: Request) {
    try {
        const { idea } = await req.json();

        if (!idea || typeof idea !== 'string') {
            return NextResponse.json(
                { error: 'idea is required' },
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

        console.log(
            'DEBUG OPENAI_API_KEY:',
            apiKey ? 'exists' : 'missing'
        );

        const openaiRes = await fetch(
            'https://api.openai.com/v1/chat/completions',
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${apiKey}`,
                },
                body: JSON.stringify({
                    // なるべく無難なモデル
                    model: 'gpt-4o-mini',
                    messages: [
                        {
                            role: 'system',
                            content:
                                'あなたはプロダクトマネージャー兼フルスタックエンジニアです。' +
                                'ユーザーのプロダクトアイディアを受け取り、' +
                                'コンセプト、ターゲットユーザー、解決する課題、提供価値、' +
                                '主要機能とサブ機能、想定技術スタック、開発プロンプトをわかりやすくまとめてください。',
                        },
                        {
                            role: 'user',
                            content: `プロダクトアイディア:\n${idea}`,
                        },
                    ],
                    temperature: 0.7,
                }),
            }
        );

        const errorText = !openaiRes.ok ? await openaiRes.text() : null;

        if (!openaiRes.ok) {
            console.error('OpenAI API error:', errorText);
            return NextResponse.json(
                {
                    error: 'Failed to call OpenAI API',
                    detail: errorText, // ← ここで OpenAI の生エラーを返す
                },
                { status: 500 }
            );
        }

        const data = await openaiRes.json();
        const content =
            data.choices?.[0]?.message?.content ??
            'AIからの返答を読み取れませんでした。';

        return NextResponse.json({ specText: content });
    } catch (err) {
        console.error('Server error in /api/generate-spec:', err);
        return NextResponse.json(
            { error: 'Server error in generate-spec API' },
            { status: 500 }
        );
    }
}

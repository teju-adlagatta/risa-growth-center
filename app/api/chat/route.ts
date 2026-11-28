export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { answerQuestion } from '@/lib/chatbot';
import { getDb } from '@/lib/db';

export async function POST(req: Request) {
  const body = await req.json();
  const question: string = body.question ?? '';
  if (!question.trim()) {
    return NextResponse.json({ error: 'question is required' }, { status: 400 });
  }
  const result = await answerQuestion(question);
  try {
    const db = getDb();
    await db.execute({
      sql: `insert into chat_log (question, answer, data_sufficient) values (?,?,?)`,
      args: [question, result.answer, result.dataSufficient ? 1 : 0]
    });
  } catch {
    // chat_log is best-effort; never fail the answer because logging failed
  }
  return NextResponse.json(result);
}

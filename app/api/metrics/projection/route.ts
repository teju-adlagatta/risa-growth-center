export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getProjectedOutcome } from '@/lib/analytics';

export async function GET() {
  const data = await getProjectedOutcome();
  return NextResponse.json(data);
}

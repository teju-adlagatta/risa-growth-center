export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getChannelBreakdown } from '@/lib/analytics';

export async function GET() {
  const data = await getChannelBreakdown();
  return NextResponse.json(data);
}

export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getWeeklyTimeseries } from '@/lib/analytics';

export async function GET() {
  const data = await getWeeklyTimeseries();
  return NextResponse.json(data);
}

export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getFunnelSummary } from '@/lib/analytics';

export async function GET() {
  const data = await getFunnelSummary();
  return NextResponse.json(data);
}

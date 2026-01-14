import { NextRequest, NextResponse } from 'next/server'
import { expandNiche } from '@/lib/query/expandNiche'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url)
    const niche = searchParams.get('niche')
    const days = parseInt(searchParams.get('timeframe') || '30', 10)

    if (!niche) {
        return NextResponse.json({ error: 'Missing niche param' }, { status: 400 })
    }

    try {
        const result = await expandNiche(niche, days)
        return NextResponse.json(result)
    } catch (e) {
        return NextResponse.json({ error: String(e) }, { status: 500 })
    }
}

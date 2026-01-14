import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
    try {
        // 1. Get User from Header Token
        const authHeader = req.headers.get('Authorization')
        let sessionUser = null
        let processingError = null

        if (authHeader) {
            const token = authHeader.replace('Bearer ', '')
            const { data: { user }, error } = await supabase.auth.getUser(token)
            sessionUser = user
            if (error) processingError = error.message
        } else {
            processingError = "No Authorization header found"
        }

        // 2. Get Last 5 Forecasts (Raw)
        const { data: forecasts, error: dbError } = await supabase
            .from('forecasts')
            .select('id, user_id, created_at')
            .order('created_at', { ascending: false })
            .limit(5)

        // 3. Check for specific known ID
        const specificId = '118d7dc6-d4f5-4688-9b16-8615fbc3efe7'
        const matchesSession = sessionUser?.id === specificId

        return NextResponse.json({
            session: {
                has_token: !!authHeader,
                user_id: sessionUser?.id || "None",
                email: sessionUser?.email || "None",
                error: processingError
            },
            database: {
                recent_forecasts: forecasts,
                error: dbError
            },
            diagnosis: {
                is_logged_in: !!sessionUser,
                mismatch_warning: sessionUser && forecasts?.[0] && sessionUser.id !== forecasts[0].user_id,
                target_user_found: matchesSession
            }
        })
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Unknown error'
        return NextResponse.json({ error: message }, { status: 500 })
    }
}

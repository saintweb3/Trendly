import { supabase } from './supabase/server'

interface RateLimitResult {
    allowed: boolean
    remaining: number
}

const HOURLY_LIMIT = 20

/**
 * Checks if the given IP has exceeded the request limit in the last hour.
 * Logs the request if allowed.
 */
export async function checkRateLimit(ip: string, route: string = 'api'): Promise<RateLimitResult> {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()

    // 1. Count requests from this IP in the last hour
    const { count, error } = await supabase
        .from('request_logs')
        .select('*', { count: 'exact', head: true })
        .eq('ip', ip)
        .eq('route', route)
        .gte('created_at', oneHourAgo)

    if (error) {
        console.error('Rate limit check failed:', error)
        // Fail open to avoid blocking users on DB errors
        return { allowed: true, remaining: 1 }
    }

    const requestCount = count || 0
    const remaining = Math.max(0, HOURLY_LIMIT - requestCount)

    if (requestCount >= HOURLY_LIMIT) {
        return { allowed: false, remaining: 0 }
    }

    // 2. Log this request (fire and forget to not block latency too much, though await is safer for strictness)
    // We await here to ensure we don't leak "free" requests if the insert fails often
    await supabase.from('request_logs').insert({
        ip,
        route
    })

    return { allowed: true, remaining }
}

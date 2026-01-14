import { getOrFetch } from '@/lib/cache'
import { supabase } from '@/lib/supabase/server'
import googleTrends from 'google-trends-api'


export interface TrendPoint {
    date: string
    value: number
}

export interface TrendRelatedQuery {
    query: string
    value: number // Interest score or growth percentage
    type: 'rising' | 'top'
}

export interface TrendSeries {
    keyword: string
    points: TrendPoint[]
    acceleration: number
    breakout: boolean
}



/**
 * Fetches interest over time for a keyword.
 * Returns raw points.
 */
async function fetchTrendInterest(keyword: string): Promise<TrendPoint[]> {
    const cacheKey = `trends:interest:${keyword}`

    return getOrFetch<TrendPoint[]>(cacheKey, async () => {
        try {
            const endDate = new Date()
            const startDate = new Date()
            startDate.setDate(startDate.getDate() - 90) // Last 90 days

            const res = await googleTrends.interestOverTime({
                keyword,
                startTime: startDate,
                endTime: endDate,
            })

            const data = JSON.parse(res)
            if (!data.default?.timelineData) return []

            return (data.default.timelineData || []).map((t: { formattedAxisTime: string; value: number[] }) => ({
                date: t.formattedAxisTime,
                value: t.value[0] || 0
            }))
        } catch (e) {
            console.error(`Failed to fetch trends for ${keyword}`, e)
            return []
        }
    }, { ttlSeconds: 24 * 60 * 60 }) // Cache for 24h
}

/**
 * Calculates linear regression slope.
 */
function calculateSlope(points: number[]): number {
    if (points.length < 2) return 0

    const n = points.length
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0

    for (let i = 0; i < n; i++) {
        const x = i
        const y = points[i]
        sumX += x
        sumY += y
        sumXY += x * y
        sumXX += x * x
    }

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX)
    return slope
}

/**
 * Upsert series to Supabase.
 */
async function upsertTrendSeries(series: TrendSeries, nicheId?: string) {
    if (!nicheId) return

    const { error } = await supabase
        .from('trends_timeseries')
        .upsert({
            niche_id: nicheId,
            keyword: series.keyword,
            timeframe_days: 90,
            points: series.points as unknown as Record<string, unknown>[] // cast for jsonb
        }, { onConflict: 'id' })

    if (error) {
        // Log minimal error
        // console.error('Trend persistence warning:', error.message)
    }
}

/**
 * Fetches related queries for a keyword from Google Trends.
 * Returns rising and top queries that people search alongside this term.
 */
async function fetchRelatedQueries(keyword: string): Promise<TrendRelatedQuery[]> {
    const cacheKey = `trends:related:${keyword}`

    return getOrFetch<TrendRelatedQuery[]>(cacheKey, async () => {
        try {
            const res = await (googleTrends as unknown as { relatedQueries: (opts: { keyword: string }) => Promise<string> }).relatedQueries({ keyword })
            const data = JSON.parse(res)

            const queries: TrendRelatedQuery[] = []

            // Rising queries (fastest growing)
            const rising = data.default?.rankedList?.[0]?.rankedKeyword || []
            rising.slice(0, 5).forEach((item: { query: string; value: number }) => {
                queries.push({
                    query: item.query,
                    value: item.value,
                    type: 'rising'
                })
            })

            // Top queries (most popular)
            const top = data.default?.rankedList?.[1]?.rankedKeyword || []
            top.slice(0, 3).forEach((item: { query: string; value: number }) => {
                queries.push({
                    query: item.query,
                    value: item.value,
                    type: 'top'
                })
            })

            return queries
        } catch (e) {
            console.error(`Failed to fetch related queries for ${keyword}`, e)
            return []
        }
    }, { ttlSeconds: 24 * 60 * 60 }) // Cache for 24h
}

/**
 * Compute Search Acceleration Score.
 */
/**
 * Compute Search Acceleration Score.
 */
export async function computeSearchAcceleration(expandedKeywords: string[], nicheId?: string) {
    // Null safety - return default if no keywords provided
    if (!expandedKeywords || expandedKeywords.length === 0) {
        return {
            score: 0,
            metrics: { mean_acceleration: 0, breakout_velocity: 0 },
            top_trends: [],
            related_queries: []
        }
    }

    // Limit to top 5 keywords to avoid rate limits
    const keywords = expandedKeywords.slice(0, 5)

    // ... rest of logic uses `keywords` which is now `expandedKeywords` slice
    const seriesList: TrendSeries[] = []

    // Serial fetching to be nice to Google's rate limiter
    for (const kw of keywords) {
        const points = await fetchTrendInterest(kw)
        if (points.length < 14) continue

        // Split last 14 days vs prior 14 days
        // Points are usually weekly for long ranges, but daily for 90 days.
        // Let's assume daily.
        const recent = points.slice(-14).map(p => p.value)
        const prior = points.slice(-28, -14).map(p => p.value)

        const slopeRecent = calculateSlope(recent)
        const slopePrior = calculateSlope(prior)
        const acceleration = slopeRecent - slopePrior

        const series = {
            keyword: kw,
            points: points.slice(-30), // Only keep last 30 for visualization
            acceleration,
            breakout: acceleration > 0.5 // Arbitrary threshold for "breakout"
        }

        seriesList.push(series)
        // Fire and forget persistence
        upsertTrendSeries(series, nicheId).catch(console.error)

        // Slight delay to handle rate limits if not cached
        await new Promise(r => setTimeout(r, 500))
    }

    if (seriesList.length === 0) {
        return {
            score: 0,
            metrics: { mean_acceleration: 0, breakout_velocity: 0 },
            top_trends: [],
            related_queries: []
        }
    }

    // Fetch related queries for the primary keyword (first one with data)
    const primaryKeyword = seriesList[0]?.keyword || keywords[0]
    const relatedQueries = primaryKeyword ? await fetchRelatedQueries(primaryKeyword) : []

    // Scoring
    const meanAccel = seriesList.reduce((acc, s) => acc + s.acceleration, 0) / seriesList.length
    const breakoutCount = seriesList.filter(s => s.breakout).length

    const normAccel = Math.min(1, Math.max(0, (meanAccel + 0.5) / 2)) // Normalize around 0
    const normBreakout = Math.min(1, breakoutCount / 3) // 3 breakouts is great

    const score = Math.round(
        (normAccel * 0.65 + normBreakout * 0.35) * 100
    )

    return {
        score,
        metrics: {
            mean_acceleration: Math.round(meanAccel * 100) / 100,
            breakout_velocity: breakoutCount
        },
        top_trends: seriesList.sort((a, b) => b.acceleration - a.acceleration),
        related_queries: relatedQueries
    }
}

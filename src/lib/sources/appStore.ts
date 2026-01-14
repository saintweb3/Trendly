import { getOrFetch } from '@/lib/cache'

export interface AppStoreItem {
    trackId: number
    trackName: string
    description: string
    averageUserRating: number
    userRatingCount: number
    price: number
    releaseDate: string
    currentVersionReleaseDate: string
    sellerName: string
    genres: string[]
    bundleId: string
    trackViewUrl: string
}

export interface AppStoreMetrics {
    saturation_count: number // Total results found (approx)
    avg_rating_top_10: number
    freshness_score: number // % of top apps updated in last 90 days
    price_barrier: number // Avg price of top apps
    top_apps: AppStoreItem[]
}

/**
 * Fetches apps from iTunes Search API.
 */
async function searchApps(term: string, limit: number = 50): Promise<AppStoreItem[]> {
    const cacheKey = `appstore:search:${term}:${limit}`

    return getOrFetch<AppStoreItem[]>(cacheKey, async () => {
        try {
            const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=software&limit=${limit}&country=us`
            const res = await fetch(url)

            if (!res.ok) {
                console.warn(`App Store API returned ${res.status} for ${term}`)
                return []
            }

            const data = await res.json()
            return (data.results || []) as AppStoreItem[]
        } catch (e) {
            console.error(`Failed to search App Store for ${term}`, e)
            return []
        }
    }, { ttlSeconds: 86400 }) // Cache for 24 hours
}

/**
 * Computes App Store Opportunity Score.
 * - High Saturation + High Quality = Low Opportunity (Red Ocean)
 * - Low Saturation + High Request/Search = Blue Ocean
 * - High Saturation + Low Quality = Disruption Opportunity
 */
export async function computeAppStoreOpportunity(keywords: string[], nicheId?: string): Promise<{
    score: number
    metrics: AppStoreMetrics
    opportunity_type: 'saturation_gap' | 'quality_gap' | 'greenfield' | 'red_ocean'
}> {
    // Null safety
    if (!keywords || keywords.length === 0) {
        return {
            score: 0,
            metrics: { saturation_count: 0, avg_rating_top_10: 0, freshness_score: 0, price_barrier: 0, top_apps: [] },
            opportunity_type: 'red_ocean'
        }
    }

    // Search for top 3 keywords and merge unique results
    const resultsMap = new Map<number, AppStoreItem>()

    for (const kw of keywords.slice(0, 3)) {
        const apps = await searchApps(kw, 50)
        apps.forEach(app => resultsMap.set(app.trackId, app))
        // Gentle rate limiting
        await new Promise(r => setTimeout(r, 200))
    }

    const uniqueApps = Array.from(resultsMap.values())

    if (uniqueApps.length === 0) {
        return {
            score: 50, // Neutral/Unknown
            metrics: { saturation_count: 0, avg_rating_top_10: 0, freshness_score: 0, price_barrier: 0, top_apps: [] },
            opportunity_type: 'greenfield' // No apps found? Might be wide open.
        }
    }

    // Sort by relevance (default API order is roughly relevance) or rating count (popularity)
    // Let's look at top 10 by relevance (which is just the first 10 unique ones roughly)
    const top10 = uniqueApps.slice(0, 10)

    // 1. Calculate Metrics
    const avgRating = top10.reduce((acc, app) => acc + (app.averageUserRating || 0), 0) / top10.length
    const avgPrice = top10.reduce((acc, app) => acc + (app.price || 0), 0) / top10.length

    const now = new Date()
    const ninetyDaysAgo = new Date(now.setDate(now.getDate() - 90))
    const freshApps = top10.filter(app => new Date(app.currentVersionReleaseDate) > ninetyDaysAgo).length
    const freshnessScore = (freshApps / top10.length) * 100

    const saturationCount = uniqueApps.length // Proxy for saturation based on our sample

    // 2. Opportunity Scoring
    let score = 50
    let opportunity_type: 'saturation_gap' | 'quality_gap' | 'greenfield' | 'red_ocean' = 'red_ocean'

    if (saturationCount < 10) {
        // Very few apps match. Blue ocean.
        score = 90
        opportunity_type = 'greenfield'
    } else if (avgRating < 3.5 && saturationCount > 20) {
        // Many apps but they suck. Quality gap.
        score = 80
        opportunity_type = 'quality_gap'
    } else if (freshnessScore < 20 && saturationCount > 20) {
        // Many apps but stale (not updated). Disruption gap.
        score = 75
        opportunity_type = 'saturation_gap' // Using saturation_gap for "stale market"
    } else if (saturationCount > 50 && avgRating > 4.5) {
        // Crowded and high quality. Red ocean.
        score = 20
        opportunity_type = 'red_ocean'
    } else {
        score = 50 // Middle ground
    }

    if (nicheId) {
        console.log(`[AppStore] Niche ${nicheId}: ${saturationCount} apps, ${avgRating.toFixed(1)} avg rating, type: ${opportunity_type}`)
    }

    return {
        score,
        metrics: {
            saturation_count: saturationCount,
            avg_rating_top_10: Math.round(avgRating * 10) / 10,
            freshness_score: Math.round(freshnessScore),
            price_barrier: Math.round(avgPrice * 100) / 100,
            top_apps: top10
        },
        opportunity_type
    }
}

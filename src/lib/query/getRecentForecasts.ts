import { supabase } from '@/lib/supabase/server'

export interface RecentForecast {
    id: string
    niche_id: string
    display_name: string
    confidence: number
    vectors: Record<string, unknown>[]
    created_at: string
}

export async function getRecentForecasts(limit: number = 4): Promise<RecentForecast[]> {
    try {
        // Fetch the latest unique niches with their most recent forecasts
        // We use a subquery/distinct logic if possible, or just fetch and filter in JS for simplicity if volume is low.
        // For Trendly, fetching top 20 and picking unique niches is fine for a landing page.

        const { data, error } = await supabase
            .from('forecasts')
            .select(`
                id,
                niche_id,
                confidence,
                vectors,
                created_at,
                niches (
                    display_name
                )
            `)
            .order('created_at', { ascending: false })
            .limit(20)

        if (error) {
            console.error('[getRecentForecasts] Supabase error:', error)
            return []
        }

        if (!data) return []

        const uniqueNiches = new Map<string, RecentForecast>()

        for (const item of data) {
            if (uniqueNiches.size >= limit) break

            const nicheId = item.niche_id
            if (!uniqueNiches.has(nicheId)) {
                const nichesData = item.niches as unknown as { display_name: string } | null
                uniqueNiches.set(nicheId, {
                    id: item.id,
                    niche_id: nicheId,
                    display_name: nichesData?.display_name || 'Unknown Niche',
                    confidence: item.confidence,
                    vectors: (item.vectors as unknown as Record<string, unknown>[]) || [],
                    created_at: item.created_at
                })
            }
        }

        return Array.from(uniqueNiches.values())
    } catch (err) {
        console.error('[getRecentForecasts] Critical failure:', err)
        return []
    }
}

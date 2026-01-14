import { getOrFetch } from '@/lib/cache'

export interface NpmPackageStats {
    package: string
    downloads_last_week: number
    downloads_prior_week: number
    growth_rate: number // Percentage growth week-over-week
    is_emerging: boolean // >30% growth
}

interface NpmDownloadResponse {
    downloads: number
    start: string
    end: string
    package: string
}

/**
 * Fetches download counts for a package over a date range.
 */
async function fetchDownloads(packageName: string, period: 'last-week' | 'last-month'): Promise<number> {
    const cacheKey = `npm:downloads:${packageName}:${period}`

    return getOrFetch<number>(cacheKey, async () => {
        try {
            const url = `https://api.npmjs.org/downloads/point/${period}/${encodeURIComponent(packageName)}`
            const res = await fetch(url, {
                headers: { 'Accept': 'application/json' },
                next: { revalidate: 3600 } // Cache for 1 hour
            })

            if (!res.ok) {
                console.warn(`npm API returned ${res.status} for ${packageName}`)
                return 0
            }

            const data: NpmDownloadResponse = await res.json()
            return data.downloads || 0
        } catch (e) {
            console.error(`Failed to fetch npm downloads for ${packageName}`, e)
            return 0
        }
    }, { ttlSeconds: 3600 })
}

/**
 * Fetches download range to compute week-over-week growth.
 */
async function fetchWeeklyRange(packageName: string): Promise<{ lastWeek: number; priorWeek: number }> {
    const cacheKey = `npm:weekly:${packageName}`

    return getOrFetch(cacheKey, async () => {
        try {
            // Get last 14 days of data
            const now = new Date()
            const end = new Date(now)
            end.setDate(end.getDate() - 1) // Yesterday
            const start = new Date(end)
            start.setDate(start.getDate() - 14)

            const formatDate = (d: Date) => d.toISOString().split('T')[0]
            const url = `https://api.npmjs.org/downloads/range/${formatDate(start)}:${formatDate(end)}/${encodeURIComponent(packageName)}`

            const res = await fetch(url, {
                headers: { 'Accept': 'application/json' },
                next: { revalidate: 3600 }
            })

            if (!res.ok) {
                return { lastWeek: 0, priorWeek: 0 }
            }

            const data = await res.json()
            const downloads: { day: string; downloads: number }[] = data.downloads || []

            // Split into two weeks
            const lastWeek = downloads.slice(-7).reduce((sum, d) => sum + d.downloads, 0)
            const priorWeek = downloads.slice(0, 7).reduce((sum, d) => sum + d.downloads, 0)

            return { lastWeek, priorWeek }
        } catch (e) {
            console.error(`Failed to fetch npm weekly range for ${packageName}`, e)
            return { lastWeek: 0, priorWeek: 0 }
        }
    }, { ttlSeconds: 3600 })
}

/**
 * Searches npm for packages related to keywords.
 */
async function searchPackages(query: string, limit: number = 10): Promise<string[]> {
    const cacheKey = `npm:search:${query}`

    return getOrFetch<string[]>(cacheKey, async () => {
        try {
            const url = `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=${limit}`
            const res = await fetch(url, {
                headers: { 'Accept': 'application/json' },
                next: { revalidate: 86400 } // Cache for 24h
            })

            if (!res.ok) {
                return []
            }

            const data = await res.json()
            return (data.objects || []).map((obj: { package: { name: string } }) => obj.package.name)
        } catch (e) {
            console.error(`Failed to search npm for ${query}`, e)
            return []
        }
    }, { ttlSeconds: 86400 })
}

/**
 * Computes npm ecosystem momentum for a niche.
 * Finds related packages and checks their growth rates.
 */
export async function computeNpmMomentum(keywords: string[], nicheId?: string): Promise<{
    score: number
    packages: NpmPackageStats[]
    emerging_count: number
}> {
    // Search for relevant packages
    const packageNames: string[] = []
    for (const kw of keywords.slice(0, 3)) {
        const results = await searchPackages(kw, 5)
        packageNames.push(...results)
        // Rate limit friendly delay
        await new Promise(r => setTimeout(r, 200))
    }

    // Dedupe
    const uniquePackages = Array.from(new Set(packageNames)).slice(0, 10)

    if (uniquePackages.length === 0) {
        return { score: 0, packages: [], emerging_count: 0 }
    }

    // Fetch stats for each package
    const stats: NpmPackageStats[] = []
    for (const pkg of uniquePackages) {
        const { lastWeek, priorWeek } = await fetchWeeklyRange(pkg)

        // Calculate growth rate
        const growthRate = priorWeek > 0
            ? ((lastWeek - priorWeek) / priorWeek) * 100
            : lastWeek > 100 ? 100 : 0 // New package with downloads

        const isEmerging = growthRate >= 30 && lastWeek >= 100 // 30%+ growth and at least 100 downloads

        stats.push({
            package: pkg,
            downloads_last_week: lastWeek,
            downloads_prior_week: priorWeek,
            growth_rate: Math.round(growthRate * 10) / 10,
            is_emerging: isEmerging
        })

        await new Promise(r => setTimeout(r, 100))
    }

    // Score based on emerging packages and overall growth
    const emergingCount = stats.filter(s => s.is_emerging).length
    const avgGrowth = stats.length > 0
        ? stats.reduce((sum, s) => sum + s.growth_rate, 0) / stats.length
        : 0

    // Normalize: 3+ emerging packages = high signal
    const emergingScore = Math.min(100, emergingCount * 30)
    // Normalize: 50%+ avg growth = high signal
    const growthScore = Math.min(100, Math.max(0, avgGrowth * 2))

    const score = Math.round(emergingScore * 0.6 + growthScore * 0.4)

    // Log for debugging
    if (nicheId) {
        console.log(`[npm] Niche ${nicheId}: ${emergingCount} emerging, ${avgGrowth.toFixed(1)}% avg growth, score ${score}`)
    }

    return {
        score,
        packages: stats.sort((a, b) => b.growth_rate - a.growth_rate),
        emerging_count: emergingCount
    }
}

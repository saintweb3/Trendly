import { supabase } from '@/lib/supabase/server'
import { RankedRepo } from '@/lib/sources/github'
import { PHPost } from '@/lib/sources/productHunt'
import { HNItem } from '@/lib/sources/hackerNews'
import { TrendSeries } from '@/lib/sources/googleTrends'

interface ForecastInputs {
    niche: string
    github: { repos: RankedRepo[] }
    ph: { posts: PHPost[], score: number }
    hn: { items: HNItem[], score: number }
    search: { trends: TrendSeries[], score: number }
    negative_terms?: string[]
    keyword_groups?: {
        core: string[]
        b2b_saas: string[]
        dev_infra: string[]
        adjacent: string[]
    }
}

import { Vector, VectorMetrics, VectorKeyPlayer, VectorSignals, VectorTimeContext, ForecastResult } from '@/types/forecast'

/**
 * Computes the 1-5 bar visualization segment.
 */
function getSignalBars(score: number): number {
    if (score >= 80) return 5
    if (score >= 60) return 4
    if (score >= 40) return 3
    if (score >= 20) return 2
    return 1
}

/**
 * Aggregates signals into final forecast confidence and constructs vectors.
 * Supports persisting extra metadata (e.g. subcategories) into the signal_stack.
 */
import { calculateBuildPressure } from '@/lib/scoring/buildPressure'
import { expandVectorInsights } from '@/lib/postprocess/expandVectorInsights'

// ... existing code ...

export async function generateForecast(inputs: ForecastInputs, nicheId?: string, overrideVectors?: Vector[], extraMetadata?: Record<string, unknown>): Promise<ForecastResult> {
    // 1. Calculate Component Scores
    // GitHub: Average momentum of top 10 candidates (or fewer if less exist)
    const githubScore = inputs.github.repos.length > 0
        ? inputs.github.repos.reduce((acc, r) => acc + r.momentum_score, 0) / inputs.github.repos.length
        : 0

    const launchScore = inputs.ph.score
    const discussScore = inputs.hn.score
    const searchScore = inputs.search.score

    // 2. Compute Weighted Confidence (Novelty based)
    let confidence =
        (githubScore * 0.45) +
        (launchScore * 0.20) +
        (discussScore * 0.20) +
        (searchScore * 0.15)

    // 3. Apply Bonuses/Penalties
    const strongSignals = [githubScore, launchScore, discussScore, searchScore].filter(s => s >= 60).length

    if (strongSignals >= 3) confidence += 10
    else if (strongSignals >= 2) confidence += 5

    // Early builder adoption bonus: High Github, Low Search
    if (githubScore >= 60 && searchScore < 30) {
        confidence += 5
    }

    // Late/Hype penalty: High Search, Low Github
    if (searchScore >= 70 && githubScore < 30) {
        confidence -= 10
    }

    // --- Build Pressure Calibration ---
    const buildPressure = calculateBuildPressure(inputs.github.repos)

    // Calibration: If Build Pressure is HIGH (>= 65), it overrides low novelty confidence.
    // This ensures mature, high-pain domains (Auth, Billing) get HIGH signal status.
    let driver = "novelty"
    if (buildPressure.score >= 65 && buildPressure.score > confidence) {
        confidence = buildPressure.score
        driver = "pressure"
    }

    confidence = Math.max(0, Math.min(100, Math.round(confidence)))



    // ...

    // 4. Generate Vectors (Clustering)
    let vectors = overrideVectors || clusterVectors(inputs)

    // --- Vector Insights Expansion (GPT-5 Nano) ---
    // Enrich vectors with "what this is" and "build opps"
    if (vectors.length > 0) {
        const enrichedVectors = await Promise.all(vectors.map(async (v) => {
            // Skip low signal or generic ones if we want to save tokens, but safety is inside the function too.
            // We need to construct the evidence object from the vector's key_players to pass to the expander.
            // The vector structure has key_players: { name, url, type }
            // But expandVectorInsights wants { repos, producthunt, hackernews } with details.
            // We can Map back to inputs to get details?
            // Or just use what we have. expandVectorInsights signature expects simpler evidence structure?
            // Let's check expandVectorInsights signature.
            // evidence: { repos: {name, description...}, ... }
            // We have access to `inputs` here! We can match by URL or Name.

            const repoMap = new Map(inputs.github.repos.map(r => [r.html_url, r]))
            const phMap = new Map(inputs.ph.posts.map(p => [p.url, p]))

            const evidence = {
                repos: v.key_players.filter(p => p.type === 'repo').map(p => {
                    const r = repoMap.get(p.url)
                    return {
                        name: p.name,
                        description: r?.description,
                        stars: r?.stargazers_count || 0,
                        velocity: r?.metrics.star_velocity || 0
                    }
                }),
                producthunt: v.key_players.filter(p => p.type === 'product').map(p => {
                    const ph = phMap.get(p.url)
                    return { name: p.name, tagline: ph?.tagline }
                }),
                hackernews: v.key_players.filter(p => p.type === 'discussion').map(p => ({ title: p.name }))
            }

            const status = v.signal_strength >= 60 ? 'breakout' : v.signal_strength >= 40 ? 'emerging' : 'low_signal'

            // Only enrich strictly valid signals
            if (status === 'low_signal') return v

            const insights = await expandVectorInsights(inputs.niche, {
                title: v.title,
                status: status as "breakout" | "emerging",
                confidence: v.signal_strength,
                evidence
            })

            if (insights) {
                return { ...v, insights }
            }
            return v
        }))
        vectors = enrichedVectors
    }

    // 5. Generate X Post (Context aware)
    const xPost = draftXPost(inputs.niche, confidence, vectors)

    const signalStack = {
        github: getSignalBars(githubScore),
        launch: getSignalBars(launchScore),
        discussion: getSignalBars(discussScore),
        search: getSignalBars(searchScore),
        build_pressure: buildPressure,
        driver: driver,
        ...extraMetadata
    }

    // 6. Persist to DB
    if (nicheId) {
        await upsertForecast(nicheId, confidence, vectors, signalStack, xPost)
    }

    return {
        confidence,
        signal_stack: signalStack,
        vectors,
        x_post: xPost
    }
}

/**
 * Advanced Clustering: Seeding + N-gram Residuals
 * 1. Seed clusters with GPT-generated semantic concepts (keyword_groups).
 * 2. Assign items to these seed clusters if they match.
 * 3. Run n-gram clustering on UNASSIGNED items to find unpredictable patterns.
 * 4. Merge and rank.
 */
export function clusterVectors(inputs: ForecastInputs): Vector[] {
    // Collect all text
    const documents: {
        id: string,
        text: string,
        type: 'repo' | 'product' | 'discussion',
        item: RankedRepo | PHPost | HNItem
    }[] = []

    // Helper to extract keywords from text for matching
    const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, ' ')

    inputs.github.repos.forEach(r => documents.push({
        id: `repo:${r.id}`,
        text: clean(`${r.name} ${r.description} ${r.topics?.join(" ")}`),
        type: 'repo',
        item: r
    }))
    inputs.ph.posts.forEach(p => documents.push({
        id: `ph:${p.id}`,
        text: clean(`${p.name} ${p.tagline} ${p.topics.edges.map(e => e.node.name).join(" ")}`),
        type: 'product',
        item: p
    }))
    inputs.hn.items.forEach(i => documents.push({
        id: `hn:${i.id}`,
        text: clean(i.title),
        type: 'discussion',
        item: i
    }))

    // -- 1. Seed Clusters --
    // We treat each keyword in the groups as a potential "Concept Vector"
    const seedVectors = new Map<string, {
        title: string,
        category: 'core' | 'b2b' | 'infra' | 'ngram',
        matches: Set<string> // Set of document IDs to avoid double counting
    }>()

    const groups = inputs.keyword_groups || { core: [], b2b_saas: [], dev_infra: [], adjacent: [] }

    // Initialize seeds
    const addSeed = (term: string, cat: 'core' | 'b2b' | 'infra') => {
        if (!term) return
        seedVectors.set(term.toLowerCase(), { title: term, category: cat, matches: new Set() })
    }

    groups.core.forEach(t => addSeed(t, 'core'))
    groups.b2b_saas.forEach(t => addSeed(t, 'b2b'))
    groups.dev_infra.forEach(t => addSeed(t, 'infra'))

    // Assign docs to seeds
    const assignedDocIds = new Set<string>()

    documents.forEach(doc => {
        // Find best matching seed
        // Priority: Core > Infra > B2B
        // We iterate all seeds and find matches.
        // If a doc matches multiple, we favor the longest specific match? Or just the first priority group?

        let bestMatch: string | null = null
        let bestMatchLen = 0

        // Convert entries to array for downlevel iteration
        const entries = Array.from(seedVectors.entries())
        for (const [term] of entries) {
            if (doc.text.includes(term)) {
                // Heuristic: Prefer longer specific terms (e.g. "usage based billing" > "billing")
                if (term.length > bestMatchLen) {
                    bestMatch = term
                    bestMatchLen = term.length
                }
            }
        }

        if (bestMatch) {
            seedVectors.get(bestMatch)?.matches.add(doc.id)
            assignedDocIds.add(doc.id)
        }
    })

    // -- 2. N-gram Residuals --
    // Process items that were NOT assigned to any seed
    const unassignedDocs = documents.filter(d => !assignedDocIds.has(d.id))
    const residualTokens = new Map<string, number>()

    // Stopwords (same as before)
    const stopWords = new Set([
        'the', 'and', 'for', 'with', 'new', 'app', 'tool', 'platform', 'using', 'based', 'open', 'source', 'via', 'show', 'ask', 'launch',
        'solution', 'framework', 'library', 'system', 'build', 'create', 'make', 'simple', 'fast', 'easy', 'best', 'top', 'list', 'guide',
        'software', 'application', 'development', 'developer', 'service', 'api', 'sdk', 'cloud', 'native', 'modern', 'next', 'gen',
        'stack', 'web', 'mobile', 'react', 'node', 'javascript', 'typescript', 'python', 'go', 'rust', 'version', 'release', 'update',
        'management', 'manager', 'manage', 'database', 'db', 'server', 'client', 'interface', 'ui', 'ux', 'design', 'style', 'components',
        'integration', 'integrate', 'support', 'supports', 'supported', 'compatible', 'plugin', 'extension', 'module', 'package',
        'code', 'coding', 'programming', 'language', 'features', 'featured', 'introducing', 'announcing', 'beta', 'alpha', 'v1', 'v2',
        'your', 'you', 'from', 'that', 'this', 'are', 'can', 'will', 'have', 'has', 'was', 'were', 'but', 'not', 'only', 'just', 'more',
        'like', 'than', 'into', 'over', 'under', 'between', 'through', 'after', 'before', 'during', 'while', 'where', 'when', 'who', 'what',
        'multi', 'cross', 'high', 'performance', 'level', 'low', 'real', 'time', 'data', 'driven', 'project', 'repository', 'repo',
        'well', 'good', 'bad', 'simple', 'complex', 'another', 'other', 'some', 'any', 'all', 'why', 'how', 'wrapper', 'connector', 'client',
        'implementation', 'example', 'demo', 'test', 'tests', 'testing', 'check', 'checker', 'plugin', 'middleware', 'handler', 'provider',
        'starters', 'boilerplate', 'template',
        'tech', 'technology', 'tools', 'artificial', 'intelligence', 'ai', 'ml', 'system', 'platform'
    ])

    unassignedDocs.forEach(doc => {
        const tokens = doc.text.split(/\s+/).filter(t => t.length > 0)

        const process = (slice: string[], boost: number) => {
            if (slice.some(t => stopWords.has(t) || t.length < 2)) return
            const phrase = slice.join(" ")
            if (inputs.negative_terms?.some(neg => phrase.includes(neg))) return
            if (!inputs.niche.toLowerCase().includes(phrase)) {
                residualTokens.set(phrase, (residualTokens.get(phrase) || 0) + (1 * boost))
            }
        }

        // Bigrams & Trigrams on residuals
        for (let i = 0; i < tokens.length - 1; i++) process(tokens.slice(i, i + 2), 2)
        for (let i = 0; i < tokens.length - 2; i++) process(tokens.slice(i, i + 3), 3)
    })

    // Get top residual vectors
    const topResiduals = Array.from(residualTokens.entries())
        .filter(e => e[1] >= 2.5) // Same threshold
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)

    // Convert residuals to vector structure
    topResiduals.forEach(([term]) => { // 'count' was unused
        // Add to map, finding matches in unassigned docs
        seedVectors.set(term, { title: term, category: 'ngram', matches: new Set() })
        unassignedDocs.filter(d => d.text.includes(term)).forEach(d => {
            seedVectors.get(term)?.matches.add(d.id)
        })
    })

    // -- 3. Final Vector Construction --
    const vectors: Vector[] = []

    const seedEntries = Array.from(seedVectors.entries())
    for (const [, seed] of seedEntries) { // 'term' was unused
        if (seed.matches.size === 0) continue

        // Gather players AND aggregate metrics
        const uniquePlayers = new Map<string, { name: string, url: string, type: 'repo' | 'product' | 'discussion', score: number, age_days: number, velocity: number, stars?: number, upvotes?: number, comments?: number }>()
        let totalMomentum = 0
        let maxAgeDays = 0

        // Metrics accumulators
        let totalStars = 0
        let totalVelocity = 0
        let repoCount = 0
        let launchCount = 0
        let totalUpvotes = 0
        let threadCount = 0
        let totalComments = 0

        seed.matches.forEach((docId: string) => {
            const doc = documents.find(d => d.id === docId)
            if (!doc) return

            if (doc.type === 'repo') {
                const r = doc.item as RankedRepo
                const created = new Date(r.created_at).getTime()
                const age = (Date.now() - created) / (86400 * 1000)
                if (age > maxAgeDays) maxAgeDays = age

                const stars = r.stargazers_count || 0
                totalStars += stars
                totalVelocity += r.metrics.star_velocity || 0
                repoCount++

                uniquePlayers.set(r.html_url, {
                    name: r.full_name,
                    url: r.html_url,
                    type: 'repo',
                    score: r.momentum_score,
                    age_days: age,
                    velocity: r.metrics.star_velocity,
                    stars
                })
                totalMomentum += (r.momentum_score || 0)
            } else if (doc.type === 'product') {
                const p = doc.item as PHPost
                const upvotes = p.votesCount || 0
                totalUpvotes += upvotes
                launchCount++

                uniquePlayers.set(p.url, {
                    name: p.name,
                    url: p.url,
                    type: 'product',
                    score: 50,
                    age_days: 1,
                    velocity: 1,
                    upvotes
                })
                totalMomentum += 50
            } else {
                const i = doc.item as HNItem
                if (i.url) {
                    const comments = i.descendants || 0
                    totalComments += comments
                    threadCount++

                    uniquePlayers.set(i.url, {
                        name: i.title,
                        url: i.url,
                        type: 'discussion',
                        score: 30,
                        age_days: 1,
                        velocity: 1,
                        comments
                    })
                    totalMomentum += 30
                }
            }
        })

        const topPlayers = Array.from(uniquePlayers.values()).sort((a, b) => b.score - a.score).slice(0, 3)
        const matchCount = seed.matches.size

        // --- SCORING & GATING ---

        // 1. Incumbent Penalty: If all top players are old (>730 days / 2 years) and velocity is low (< 0.5 stars/day), kill the vector.
        // "Homebrew" check
        const avgAge = topPlayers.reduce((acc, p) => acc + p.age_days, 0) / topPlayers.length
        const avgVelocity = topPlayers.reduce((acc, p) => acc + p.velocity, 0) / topPlayers.length

        const isIncumbent = avgAge > 730 && avgVelocity < 1.0 // 2 years old and < 1 star/day is "Stale Incumbent"

        // 2. Momentum Gate:
        // Must have at least one player with score > 40 OR multiple signals
        const hasHighMomentum = topPlayers.some(p => p.score > 40)
        const isConverging = matchCount >= 3

        if (!hasHighMomentum && !isConverging) {
            // Too weak, skip or heavily penalize
            continue
        }

        // Boost score for "Core" and "Infra" tags from GPT
        let confidenceBoost = 0
        if (seed.category === 'core') confidenceBoost = 15
        if (seed.category === 'infra') confidenceBoost = 10
        if (seed.category === 'b2b') confidenceBoost = 5

        // Initial Score
        let signalStrength = 40 + (matchCount * 8) + confidenceBoost + (totalMomentum / 20)

        // Apply Incumbent Penalty
        if (isIncumbent) {
            signalStrength *= 0.4 // Heavy 60% penalty
        }

        // Cap at 99
        signalStrength = Math.min(99, signalStrength)

        // Title formatting
        const displayTitle = seed.title.split(" ").map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")

        // Compute per-vector signal breakdown
        const repoPlayers = topPlayers.filter(p => p.type === 'repo')
        const productPlayers = topPlayers.filter(p => p.type === 'product')
        const discussionPlayers = topPlayers.filter(p => p.type === 'discussion')

        const githubSignal = repoPlayers.length > 0
            ? Math.min(100, repoPlayers.reduce((acc, p) => acc + p.score, 0) / repoPlayers.length)
            : 0
        const launchSignal = productPlayers.length > 0 ? 60 + (productPlayers.length * 10) : 0
        const discussionSignal = discussionPlayers.length > 0 ? 50 + (discussionPlayers.length * 15) : 0

        // Time context
        const avgAgeMonths = Math.round(avgAge / 30)
        const newestAgeDays = Math.min(...topPlayers.map(p => p.age_days))
        const recentCount = topPlayers.filter(p => p.age_days < 30).length
        const recentActivity = recentCount > 0
            ? `${recentCount} signal${recentCount > 1 ? 's' : ''} in last 30 days`
            : avgAgeMonths < 12 ? 'Active in past year' : 'Established players'

        // --- BUILD EVIDENCE-BASED WHY_NOW ---
        const avgVel = repoCount > 0 ? Math.round(totalVelocity / repoCount * 10) / 10 : 0
        const avgUpvotes = launchCount > 0 ? Math.round(totalUpvotes / launchCount) : 0

        const parts: string[] = []

        if (repoCount > 0 && totalStars > 0) {
            const starsDisplay = totalStars >= 1000 ? `${(totalStars / 1000).toFixed(1)}k` : totalStars.toString()
            parts.push(`${repoCount} repo${repoCount > 1 ? 's' : ''} with ${starsDisplay}★ total (${avgVel}★/day avg)`)
        }

        if (launchCount > 0) {
            parts.push(`${launchCount} recent launch${launchCount > 1 ? 'es' : ''} averaging ${avgUpvotes} upvotes`)
        }

        if (threadCount > 0 && totalComments > 0) {
            parts.push(`${threadCount} HN thread${threadCount > 1 ? 's' : ''} with ${totalComments} comments`)
        }

        const whyNow = parts.length > 0
            ? parts.join('. ') + '.'
            : `${seed.category === 'ngram' ? 'Emerging pattern' : 'Active signal'} detected across ${matchCount} sources.`

        // Compute metrics object
        const metrics: VectorMetrics = {
            repo_count: repoCount,
            total_stars: totalStars,
            avg_velocity: avgVel,
            stars_gained_90d: Math.round(totalVelocity * 90), // Approx stars gained
            launch_count: launchCount,
            avg_upvotes: avgUpvotes,
            thread_count: threadCount,
            total_comments: totalComments,
            trend_change_pct: 0, // Will be enriched later if search data available
            npm_downloads: 0,
            npm_growth: 0,
            reddit_threads: 0,
            reddit_engagement: 0,
            so_questions: 0,
            app_count: 0,
            app_rating: 0
        }

        vectors.push({
            title: displayTitle,
            why_now: whyNow,
            key_players: topPlayers.map(p => ({
                name: p.name,
                url: p.url,
                type: p.type,
                stars: p.stars,
                velocity: p.type === 'repo' ? Number(p.velocity.toFixed(1)) : undefined,
                age_days: Math.round(p.age_days)
            })),
            signal_strength: Number(signalStrength.toFixed(1)),
            signals: {
                github: Math.round(githubSignal),
                launch: Math.min(100, launchSignal),
                discussion: Math.min(100, discussionSignal),
                search: 50, // Will be enriched with actual search correlation if available
                npm: 0,
                reddit: 0,
                stackoverflow: 0,
                appStore: 0
            },
            metrics,
            time_context: {
                avg_age_months: avgAgeMonths,
                newest_signal_days: Math.round(newestAgeDays),
                recent_activity: recentActivity
            }
        })
    }

    // Sort by strength, tie-break with player count
    return vectors.sort((a, b) => b.signal_strength - a.signal_strength).slice(0, 8)
}

/**
 * Drafts an X post.
 */
function draftXPost(niche: string, confidence: number, vectors: Vector[]): string {
    const barCount = Math.floor(confidence / 20) + 1
    const bars = "█".repeat(Math.min(5, barCount)) + "░".repeat(Math.max(0, 5 - barCount))

    let text = `Adoption signal detected in ${niche}.\n\n`
    text += `Confidence: ${bars} ${confidence}%\n\n`
    text += `Breakout Vectors:\n`
    vectors.slice(0, 2).forEach(v => {
        text += `- ${v.title}: ${v.why_now}\n`
    })
    text += `\n#trendly #builders`
    return text
}

/**
 * Persist final forecast.
 */
async function upsertForecast(nicheId: string, confidence: number, vectors: Vector[], signalStack: Record<string, unknown>, xPost: string) {
    const { error } = await supabase
        .from('forecasts')
        .insert({
            niche_id: nicheId,
            confidence,
            vectors: vectors as unknown as Record<string, unknown>[], // cast for jsonb
            signal_stack: signalStack,
            x_post: xPost,
            timeframe_days: 30
        })

    if (error) console.error('Forecast upsert error:', error)
}

import { createClient } from '@supabase/supabase-js'
import OpenAI from 'openai'

// Initialize OpenAI (Server-side only)
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
})

// Initialize Admin Supabase Client for caching (using Service Role Key if available, or just standard key)
// Note: In a real app ensure we use the SERVICE_ROLE_KEY for writing to cache without RLS if needed, 
// or ensure the table allows public inserts? 
// For this environment, we'll try to reuse the existing server client pattern or standard client if env vars are present.
// Initialize Admin Supabase Client for caching
const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseServiceKey) {
    if (process.env.NODE_ENV !== 'production') {
        console.warn('Supabase env vars missing in expandNiche')
    }
}

const supabase = createClient(supabaseUrl!, supabaseServiceKey!)

export interface ExpandedNiche {
    raw_niche: string
    canonical_niche: string
    intent: "dev_tools" | "saas" | "consumer_app" | "infra" | "mixed"
    keyword_groups: {
        core: string[]          // 4–8 terms (must be software/app relevant)
        b2b_saas: string[]      // 3–6 terms
        dev_infra: string[]     // 3–6 terms
        adjacent: string[]      // 2–5 terms
    }
    github_queries: string[]  // 4–8 GitHub Search API query strings
    ph_keywords: string[]     // 6–12 keywords for filtering posts
    hn_keywords: string[]     // 6–12 keywords for filtering stories
    trends_keywords: string[] // 6–12 keywords for trends
    negative_terms: string[]   // 6–15 noise filters
}

/**
 * Expands a broader niche topic into specific developer/SaaS queries using GPT-5 Nano.
 */
export async function expandNiche(niche: string, timeframeDays: number, onProgress?: (msg: string) => void): Promise<ExpandedNiche> {
    const raw_niche = niche.trim()
    const cacheKey = { raw_niche: raw_niche.toLowerCase(), timeframe_days: timeframeDays }

    onProgress?.(`Expanding signals for: ${niche}...`)

    // 1. Check Cache
    const { data: cached } = await supabase
        .from('query_expansions')
        .select('*')
        .eq('raw_niche', cacheKey.raw_niche)
        .eq('timeframe_days', cacheKey.timeframe_days)
        .gt('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()) // 7 days TTL
        .single()

    if (cached) {
        console.log(`[QueryExpansion] Cache hit for "${niche}"`)
        onProgress?.(`Using cached signal expansion for ${niche}.`)
        return cached.payload_json as ExpandedNiche
    }

    console.log(`[QueryExpansion] Cache miss for "${niche}", calling GPT-5 Nano...`)
    onProgress?.(`Identifying key players and keywords with GPT-5...`)

    try {
        // 2. Call GPT-5 Nano
        const isAppQuery = raw_niche.match(/\b(app|tool|platform|software|system)\b/i)

        const systemPrompt = `
You are the "Convergence Engine" for Trendly.
User Input: "${niche}"
        Timeframe: Past ${timeframeDays} days.

CRITICAL RULES:
        1. ** Context Awareness **:
        - If input is an "Idea"(e.g. "app for couples", "fitness platform"), you MUST find ** Existing Competitors & Reference Implementations **.
   - Input "${niche}" -> Canonical: "${isAppQuery ? 'Consumer/SaaS Apps in ' + niche.replace(/\b(app|tool)\b/gi, '').trim() : niche + ' Software'}"(Use professional industry terms).

2. ** Keyword Strategy **:
   - ** For "App" queries **: Generate keywords for * products *: "couples calendar", "shared finance app", "relationship tracker", "date planner".
   - ** Negative Terms **: If "app for X", BLOCK generic dev noise unless asked. (Block: "cli", "sdk", "compiler", "library", "framework").
   - ** Generic Terms **: BLOCK "tools", "tech", "software", "solution" as independent tags.

3. ** Find the Tooling Layer ** (Only if NOT an app idea query):
        - If input is "Database", find "SQLite sync", "Vector store", etc.

Detailed Output Guide:
- ** canonical_niche **: Professional industry term(e.g. "Relationship FinTech" vs "couples money").
- ** intent **: "saas"(if app query), "dev_tools"(if infra query), or "mixed".
- ** keyword_groups **:
        - core: Specific product types or tech standards.
    - b2b_saas: Paying keywords.
    - dev_infra: The stack / components.
    - adjacent: Blurring fields.
- ** github_queries **: Active repos. "stars:>20 topic:couples pushed:>=..."
            - ** ph_keywords **: Specific functional terms("shared journal", "sync").
- ** negative_terms **:
        - If App Query: ["job", "hiring", "course", "tutorial", "pdf", "cli", "sdk", "api client", "library"].
    - Else: ["job", "hiring", "course", "tutorial", "pdf"].

Output strictly JSON.
`
        const completion = await openai.chat.completions.create({
            model: "gpt-5-nano",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: `Expand: "${niche}"` }
            ],
            temperature: 1, // GPT-5 Nano strictly requires default temperature (1)
            response_format: { type: "json_object" }
        })

        const content = completion.choices[0].message.content
        if (!content) throw new Error("Empty response from GPT")

        const result = JSON.parse(content) as ExpandedNiche

        // Validate structure vaguely (or assume GPT followed schema)
        result.raw_niche = raw_niche // Ensure consistency

        // FORCE BROAD QUERY (Point 1B: Guaranteed Coverage)
        const dateStr = getDateString(timeframeDays)
        const coreTerms = result.keyword_groups.core.slice(0, 3).map(k => `"${k}"`).join(" OR ")
        const broadQuery = `(${coreTerms || raw_niche}) in:name,description stars:>10 pushed:>=${dateStr}`

        // Ensure broad query is first
        result.github_queries = [broadQuery, ...result.github_queries].slice(0, 5)

        // 3. Cache Result
        await supabase.from('query_expansions').upsert({
            raw_niche: cacheKey.raw_niche,
            timeframe_days: cacheKey.timeframe_days,
            payload_json: result
        }, { onConflict: 'raw_niche, timeframe_days' })

        return result

    } catch (error) {
        console.error("[QueryExpansion] Failed:", error)
        return getFallbackExpansion(niche, timeframeDays)
    }
}

function getFallbackExpansion(niche: string, timeframeDays: number): ExpandedNiche {
    const starFloor = timeframeDays === 7 ? 10 : timeframeDays === 14 ? 25 : 50
    const dateStr = getDateString(timeframeDays)

    return {
        raw_niche: niche,
        canonical_niche: `${niche} Software`,
        intent: "mixed",
        keyword_groups: {
            core: [`${niche} app`, `${niche} api`, `${niche} saas`, `${niche} tool`],
            b2b_saas: [`${niche} management`, `${niche} platform`],
            dev_infra: [`${niche} sdk`, `${niche} data`],
            adjacent: [`${niche} automation`]
        },
        github_queries: [
            `${niche} boilerplate stars:> ${starFloor} pushed:>= ${dateStr} `,
            `${niche} starter stars:> ${starFloor} pushed:>= ${dateStr} `,
            `${niche} api stars:> ${starFloor} pushed:>= ${dateStr} `,
            `${niche} tool stars:> ${starFloor} pushed:>= ${dateStr} `,
            `topic:${niche} stars:> ${starFloor} pushed:>= ${dateStr} `
        ],
        ph_keywords: [niche.toLowerCase(), "app", "tool", "platform"],
        hn_keywords: [niche.toLowerCase(), "launch", "show hn"],
        trends_keywords: [niche, `${niche} software`, `${niche} app`],
        negative_terms: ["hardware", "job", "hiring", "course", "tutorial", "pdf"]
    }
}

function getDateString(daysAgo: number): string {
    const date = new Date()
    date.setDate(date.getDate() - daysAgo)
    return date.toISOString().split('T')[0]
}

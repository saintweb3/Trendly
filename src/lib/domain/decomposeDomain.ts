import { createClient } from '@supabase/supabase-js'
import OpenAI from 'openai'

// Initialize OpenAI
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
})

// Initialize Supabase Client
const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

const supabase = createClient(supabaseUrl!, supabaseServiceKey!)

export interface DomainDecomposition {
    domain: string
    subcategories: {
        id: string
        label: string
        keywords: string[]
    }[]
}

export async function decomposeDomain(domain: string, onProgress?: (msg: string) => void): Promise<DomainDecomposition> {
    const rawDomain = domain.trim().toLowerCase()
    const cacheKey = `domain:${rawDomain}`

    onProgress?.(`Checking cache for domain: ${domain}...`)

    // 1. Check Cache (14 days TTL)
    const { data: cached } = await supabase
        .from('query_expansions')
        .select('*')
        .eq('raw_niche', cacheKey)
        .gt('created_at', new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString())
        .single()

    if (cached) {
        console.log(`[DomainDecomposition] Cache hit for "${domain}"`)
        onProgress?.(`Cache hit! Loading architecture for ${domain}...`)
        return cached.payload_json as DomainDecomposition
    }

    console.log(`[DomainDecomposition] Cache miss for "${domain}", calling GPT-5 Nano...`)
    onProgress?.(`Analyzing domain architecture with GPT-5 Nano...`)

    try {
        const systemPrompt = `
You are the "Domain Architect" for Trendly.
Input: A broad market domain (e.g. "fitness", "cooking", "productivity").
Output: Decompose this domain into 4-7 specific, buildable product subcategories.

Rules:
1. **Buildable Archetypes Only**: Focus on SaaS, Apps, Tools, or Platforms. Avoid generic concepts like "healthy eating" (too broad) -> Use "Meal Planning Apps" or "Macro Trackers".
2. **Distinct & Specific**: "Fitness" -> "Workout Loggers", "Personal Trainer CRMs", "Running Social Networks". NOT "General Fitness".
3. **Keywords**: For each subcategory, provide 3-5 core search terms for GitHub/ProductHunt.

Output JSON format:
{
  "domain": "string",
  "subcategories": [
    {
      "id": "slug-style-id",
      "label": "Human Readable Label",
      "keywords": ["term1", "term2"]
    }
  ]
}
`
        const completion = await openai.chat.completions.create({
            model: "gpt-5-nano",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: `Decompose: "${domain}"` }
            ],
            response_format: { type: "json_object" },
            // temperature: 1 (default)
        })

        const content = completion.choices[0].message.content
        if (!content) throw new Error("Empty response from GPT")

        const result = JSON.parse(content) as DomainDecomposition
        result.domain = domain // Ensure consistency

        // 3. Cache Result
        await supabase.from('query_expansions').upsert({
            raw_niche: cacheKey,
            timeframe_days: 14, // Abuse this field for TTL tracking or just static
            payload_json: result
        }, { onConflict: 'raw_niche, timeframe_days' })

        return result

    } catch (error) {
        console.error("[DomainDecomposition] Failed:", error)
        // Fallback: Just return the domain itself as a single subcategory
        return {
            domain: domain,
            subcategories: [
                {
                    id: domain.replace(/\s+/g, '-'),
                    label: `${domain} Products`,
                    keywords: [domain, `${domain} app`, `${domain} software`]
                }
            ]
        }
    }
}

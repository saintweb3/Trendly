import OpenAI from 'openai'
import { RankedRepo } from '@/lib/sources/github'
import { PHPost } from '@/lib/sources/productHunt'
import { HNItem } from '@/lib/sources/hackerNews'

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
})

export interface GroundedVector {
    title: string
    related_to_query: string
    why_now: string
    evidence: {
        repos: string[]
        producthunt: string[]
        hackernews: string[]
    }
    confidence: number
}

export interface VectorLabelResult {
    verdict: "enough_signal" | "low_signal" | "off_target"
    reason: string
    vectors: GroundedVector[]
    suppressed_topics: string[]
}

export async function labelVectors(
    niche: string,
    canonicalNiche: string,
    repos: RankedRepo[] = [],
    phPosts: PHPost[] = [],
    hnItems: HNItem[] = []
): Promise<VectorLabelResult> {
    // Defensive checks (Point 5A/B)
    const safeRepos = Array.isArray(repos) ? repos : []
    const safePh = Array.isArray(phPosts) ? phPosts : []
    const safeHn = Array.isArray(hnItems) ? hnItems : []

    if (safeRepos.length === 0 && safePh.length === 0 && safeHn.length === 0) {
        return {
            verdict: "low_signal",
            reason: "No input candidates provided.",
            vectors: [],
            suppressed_topics: []
        }
    }
    // 1. Prepare context for LLM
    // Serialize top N items to save context
    const repoContext = safeRepos.slice(0, 15).map(r => {
        try {
            const vel = r.metrics?.star_velocity ? r.metrics.star_velocity.toFixed(2) : '0.00'
            return `- [Repo] ${r.full_name}: ${r.description || ''} (Stars: ${r.stargazers_count || 0}, Velocity: ${vel})`
        } catch { return '' }
    }).filter(Boolean).join('\n')

    const phContext = safePh.slice(0, 10).map(p => {
        try {
            let topics = ''
            if (p.topics && Array.isArray(p.topics.edges)) {
                topics = p.topics.edges.map(e => e?.node?.name || '').filter(Boolean).join(', ')
            }
            return `- [Product] ${p.name}: ${p.tagline || ''} (Votes: ${p.votesCount || 0}, Topics: ${topics})`
        } catch { return '' }
    }).filter(Boolean).join('\n')

    const hnContext = safeHn.slice(0, 10).map(h => {
        try {
            return `- [HN] ${h.title} (Score: ${h.score || 0}, Comments: ${h.descendants || 0})`
        } catch { return '' }
    }).filter(Boolean).join('\n')

    const inputContext = `
Canonical Niche: ${canonicalNiche}
User Query: ${niche}

Candidates:
${repoContext}
${phContext}
${hnContext}
`

    console.log(`[LabelVectors] Input: ${safeRepos.length} repos, ${safePh.length} PH posts, ${safeHn.length} HN items`)

    const systemPrompt = `
You are the Vector Grounding Engine. 
Your goal is to form "Breakout Vectors" from a list of raw candidates.

RULES:
1. **Evidence Requirement**: A vector SHOULD have at least 1 item that supports it. More is better.
2. **Relevance Check**: Be GENEROUS. If items could PLAUSIBLY relate to "${canonicalNiche}" or adjacent topics, return verdict="enough_signal". Only use "off_target" if ALL items are completely unrelated spam.
3. **No Generic Titles**:
   - FORBIDDEN: "Tools", "Tech", "Software", "App", "Platform", "System", "GitHub", "Open Source", "AI" (alone).
   - ALLOWED: "AI Relationship Coaching", "Local-First Sync", "Rust GUI Frameworks".
   - Use bigrams/trigrams that include domain specific words.
4. **Verdict**:
   - "off_target": ALL items are spam/junk completely unrelated to the domain.
   - "low_signal": Very few items, unclear pattern.
   - "enough_signal": At least one plausible vector can be formed.
5. **Default to enough_signal**: When in doubt, prefer enough_signal over off_target.

Output JSON only matching constraints.
`

    try {
        const completion = await openai.chat.completions.create({
            model: "gpt-5-nano", // Semantic Router / Placeholder
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: inputContext }
            ],
            response_format: { type: "json_object" }
            // Note: Temperature must be omitted (defaults to 1) for GPT-5 Nano
        })

        const content = completion.choices[0].message.content
        if (!content) throw new Error("Empty response")

        let parsed: unknown
        try {
            parsed = JSON.parse(content)
        } catch {
            // Robust parsing: try extracting JSON block
            const match = content.match(/\{[\s\S]*\}/)
            if (match) {
                try {
                    parsed = JSON.parse(match[0])
                } catch {
                    throw new Error("VECTOR_LABELLING_INVALID_JSON")
                }
            } else {
                throw new Error("VECTOR_LABELLING_INVALID_JSON")
            }
        }

        const result = parsed as VectorLabelResult
        console.log(`[LabelVectors] Verdict: ${result.verdict}, Vectors: ${result.vectors?.length || 0}, Reason: ${result.reason}`)
        return result

    } catch (e: unknown) {
        const err = e as Error & { message: string }
        if (err.message === "VECTOR_LABELLING_INVALID_JSON") {
            throw err
        }
        console.error("Vector Labelling Failed:", err)
        // Re-throw to be handled by the route fallback mechanism
        throw new Error(`Vector Labelling Error: ${err.message}`)
    }
}

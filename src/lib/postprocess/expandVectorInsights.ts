import { OpenAI } from 'openai'

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
})

export interface VectorInsight {
    what_it_is: string
    why_now: string
    build_opportunities: string[]
    who_its_for: string
}

export async function expandVectorInsights(
    domain: string,
    vector: {
        title: string
        status: "breakout" | "emerging" | "low_signal"
        confidence: number
        evidence: {
            repos: Array<{ name: string; description?: string; stars: number; velocity: number }>
            producthunt: Array<{ name: string; tagline?: string }>
            hackernews: Array<{ title: string }>
        }
    }
): Promise<VectorInsight | null> {
    // Safety Checks
    if (vector.status === 'low_signal' || vector.confidence < 20) {
        return null
    }

    try {
        const evidenceText = [
            `Repos: ${vector.evidence.repos.map(r => `${r.name} (${r.description || ''})`).join(', ')}`,
            `Product Hunt: ${vector.evidence.producthunt.map(p => `${p.name} (${p.tagline || ''})`).join(', ')}`,
            `Hacker News: ${vector.evidence.hackernews.map(h => h.title).join(', ')}`
        ].join('\n')

        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini", // Proxy for GPT-5 Nano
            messages: [
                {
                    role: "system",
                    content: `You are a post-processing engine for a trend forecasting tool.
Your goal is to explain a specific "Breakout Vector" (a cluster of activity) in the domain "${domain}".

Rules:
1. Use ONLY the provided evidence. Do NOT invent data.
2. If evidence is thin, explicitly say so in "why_now".
3. Keep responses concise and practical.
4. Tone: calm, builder-focused, non-hype.
5. NO formatting (markdown stars, etc) inside the JSON strings.

Output JSON ONLY:
{
  "what_it_is": "max 2 sentences explaining the trend",
  "why_now": "max 2 sentences explaining the momentum/timing",
  "build_opportunities": ["idea 1", "idea 2", "idea 3"], // 3-5 bullet ideas, conservative
  "who_its_for": "1 short sentence defining the userbase"
}

Forbidden phrases: "the future of", "exploding market", "game changer", "revolutionary", "mass adoption".`
                },
                {
                    role: "user",
                    content: `Vector Title: "${vector.title}"
Status: ${vector.status}
Confidence: ${vector.confidence}%

Evidence:
${evidenceText}`
                }
            ],
            temperature: 0.2,
            response_format: { type: "json_object" }
        })

        const content = response.choices[0].message.content
        if (!content) return null

        const result = JSON.parse(content) as VectorInsight
        return result

    } catch (error) {
        console.error(`[VectorInsights] Failed for ${vector.title}:`, error)
        return null
    }
}

import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit } from '@/lib/rateLimit'
import { supabase } from '@/lib/supabase/server'
import { decomposeDomain } from '@/lib/domain/decomposeDomain'
import { analyzeNiche } from '@/lib/scoring/analyzeNiche'
import { Vector } from '@/types/forecast'


const IN_MEMORY_CACHE = new Map<string, { data: unknown, timestamp: number }>()
const CACHE_TTL_MS = 60 * 1000 // 60 seconds in-memory cache

export async function POST(req: NextRequest) {
    const forwardedFor = req.headers.get('x-forwarded-for')
    const ip = forwardedFor ? forwardedFor.split(',')[0] : '127.0.0.1'

    // 1. Rate Limiting
    const { allowed, remaining } = await checkRateLimit(ip, '/api/forecast')
    if (!allowed) {
        return NextResponse.json({ error: 'Rate limit exceeded.' }, { status: 429 })
    }

    // 2. Input Validation
    let body
    try {
        body = await req.json()
    } catch {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }

    const { niche, timeframe_days = 30 } = body

    if (!niche || typeof niche !== 'string') {
        return NextResponse.json({ error: 'Missing or invalid "niche" field' }, { status: 400 })
    }

    const cacheKey = `forecast:v2:${niche.toLowerCase()}:${timeframe_days}`

    // 3. In-Memory Cache Check
    const cached = IN_MEMORY_CACHE.get(cacheKey)
    if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
        return NextResponse.json({ ...(cached.data as Record<string, unknown>), freshness: 'fresh_in_memory' })
    }

    // 4. TransformStream for SSE
    const encoder = new TextEncoder()
    const { readable, writable } = new TransformStream()
    const writer = writable.getWriter()

    const sendEvent = async (type: string, data: unknown) => {
        try {
            await writer.write(encoder.encode(`${JSON.stringify({ type, data })}\n`))
        } catch (e) {
            console.error('Error writing to stream', e)
        }
    }

    // Start background processing
    (async () => {
        try {
            await sendEvent('progress', 'Analyzing niche architecture...')

            // 4. Domain Decomposition
            const decomposition = await decomposeDomain(niche, (msg) => sendEvent('progress', msg))

            // Limit to top 4 subcategories to prevent timeout/rate-limit
            const subcategoriesToAnalyze = decomposition.subcategories.slice(0, 4)

            // 5. Parallel Analysis
            await sendEvent('progress', `Analyzing ${subcategoriesToAnalyze.length} sub-sectors in parallel...`)

            const analysisResults = await Promise.allSettled(
                subcategoriesToAnalyze.map(sub => analyzeNiche(sub.label, timeframe_days, (msg) => sendEvent('progress', `[${sub.label}] ${msg}`)))
            )

            const subcategoryOutputs = []
            let maxConfidence = 0
            let winningForecast = null

            for (let i = 0; i < analysisResults.length; i++) {
                const result = analysisResults[i]
                const subDef = subcategoriesToAnalyze[i]

                if (result.status === 'fulfilled') {
                    const analysis = result.value
                    const conf = analysis.forecast.confidence

                    // Update Max Confidence
                    if (conf > maxConfidence) {
                        maxConfidence = conf
                        winningForecast = analysis.forecast
                    }

                    // Determine Verdict based on subcategory confidence
                    let status: "breakout" | "emerging" | "low_signal" = "low_signal"
                    if (conf >= 70) status = "breakout"
                    else if (conf >= 40) status = "emerging"

                    // Extract key drivers (top vectors)
                    const keyDrivers = analysis.forecast.vectors.slice(0, 3).map((v: Vector) => v.title)

                    subcategoryOutputs.push({
                        label: subDef.label,
                        confidence: conf,
                        status: status,
                        evidence_summary: `${analysis.forecast.vectors.length} vectors identified`, // simplified
                        key_drivers: keyDrivers,
                    })
                } else {
                    console.error(`Subcategory analysis failed for ${subDef.label}:`, result.reason)
                    subcategoryOutputs.push({
                        label: subDef.label,
                        confidence: 0,
                        status: "low_signal" as const,
                        evidence_summary: "Analysis failed",
                        key_drivers: []
                    })
                }
            }

            // 6. Aggregate Response
            const mainForecast = winningForecast || {
                confidence: 0,
                signal_stack: { github: 1, launch: 1, discussion: 1, search: 1 },
                x_post: "No signal detected.",
                vectors: []
            }

            // Calculate user_id if authenticated
            let userId = null
            const authHeader = req.headers.get('Authorization')

            if (authHeader) {
                const token = authHeader.replace('Bearer ', '')
                if (!token || token === 'undefined') {
                    console.error('Start Forecast: Invalid token format')
                    throw new Error('Authentication failed: Invalid token')
                }

                const { data: { user }, error: authError } = await supabase.auth.getUser(token)

                if (authError || !user) {
                    console.error('Start Forecast: User token invalid or expired', authError)
                    throw new Error('Authentication failed: Session expired')
                }
                userId = user.id
            } else {
                console.log('Start Forecast: No Authorization header, running as anonymous')
            }

            console.log(`Persisting forecast for niche: ${niche}, User: ${userId || 'Anonymous'}`)

            await sendEvent('progress', 'Persisting forecast results...')

            // PERSIST DOMAIN FORECAST
            const slug = niche.toLowerCase().replace(/[^a-z0-9]+/g, '-')
            const { data: nicheRecord, error: nicheError } = await supabase
                .from('niches')
                .upsert({ slug, display_name: niche }, { onConflict: 'slug' })
                .select('id')
                .single()

            if (nicheError) console.error('Niche upsert error:', nicheError)

            if (nicheRecord) {
                const nicheId = nicheRecord.id
                const domainSignalStack = {
                    ...mainForecast.signal_stack,
                    subcategories: subcategoryOutputs.map(s => ({
                        label: s.label,
                        confidence: s.confidence,
                        status: s.status,
                        drivers: s.key_drivers
                    }))
                }

                const payload: Record<string, unknown> = {
                    niche_id: nicheId,
                    confidence: maxConfidence,
                    vectors: mainForecast.vectors,
                    signal_stack: domainSignalStack,
                    x_post: mainForecast.x_post,
                    timeframe_days: timeframe_days
                }

                if (userId) payload.user_id = userId

                const { error: insertError } = await supabase.from('forecasts').insert(payload)
                if (insertError) {
                    console.error('Forecast Insert Error:', insertError)
                } else {
                    console.error('Forecast Insert Success')
                }
            }

            const responseData = {
                status: "success",
                domain: decomposition.domain,
                domain_confidence: maxConfidence,
                forecast: mainForecast,
                subcategories: subcategoryOutputs.sort((a, b) => b.confidence - a.confidence),
                meta: {
                    rate_limit_remaining: remaining,
                    decomposition_source: "gpt-5-nano"
                }
            }

            IN_MEMORY_CACHE.set(cacheKey, { data: responseData, timestamp: Date.now() })

            // Send Final Result
            await sendEvent('result', responseData)

        } catch (error: unknown) {
            console.error('Forecast Stream Error:', error)
            const msg = error instanceof Error ? error.message : 'Internal Server Error'
            await sendEvent('error', msg)
        } finally {
            try {
                await writer.close()
            } catch (e) {
                // Ignore close errors
            }
        }
    })()

    return new NextResponse(readable, {
        headers: {
            'Content-Type': 'text/event-stream',
            'Connection': 'keep-alive',
            'Cache-Control': 'no-cache, no-transform',
        },
    })
}

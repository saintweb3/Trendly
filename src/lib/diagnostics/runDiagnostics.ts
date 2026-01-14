import { supabase } from '@/lib/supabase/server'
import OpenAI from 'openai'
import googleTrends from 'google-trends-api'

export interface DiagnosticResult {
    status: 'PASS' | 'WARN' | 'FAIL'
    latency_ms: number
    message?: string
    details?: unknown
}

export interface DiagnosticsReport {
    status: 'PASS' | 'WARN' | 'FAIL'
    timestamp: string
    environment: {
        node_version: string
        region?: string
    }
    checks: {
        env_vars: DiagnosticResult
        supabase: DiagnosticResult
        github: DiagnosticResult
        producthunt: DiagnosticResult
        hackernews: DiagnosticResult
        googletrends: DiagnosticResult
        openai: DiagnosticResult
    }
}

async function measure<T>(fn: () => Promise<T>): Promise<{ result: T | null, latency: number, error?: Error }> {
    const start = performance.now()
    try {
        const result = await fn()
        const end = performance.now()
        return { result, latency: Math.round(end - start) }
    } catch (error: unknown) {
        const end = performance.now()
        return { result: null, latency: Math.round(end - start), error: error instanceof Error ? error : new Error(String(error)) }
    }
}

/**
 * A. Environment Sanity
 */
function checkEnvironment(): DiagnosticResult {
    // Check either standard or public URL
    const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
    const missing: string[] = []

    if (!supabaseUrl) missing.push('SUPABASE_URL')
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY')
    if (!process.env.GITHUB_TOKEN) missing.push('GITHUB_TOKEN')
    if (!process.env.PRODUCTHUNT_TOKEN) missing.push('PRODUCTHUNT_TOKEN')
    if (!process.env.OPENAI_API_KEY) missing.push('OPENAI_API_KEY')

    if (missing.length > 0) {
        return {
            status: 'FAIL',
            latency_ms: 0,
            message: `Missing env vars: ${missing.join(', ')}`
        }
    }

    return {
        status: 'PASS',
        latency_ms: 0,
        message: 'All required environment variables are present'
    }
}

/**
 * B. Supabase Connectivity
 */
async function checkSupabase(): Promise<DiagnosticResult> {
    const { result, latency, error } = await measure(async () => {
        // Try to fetch 1 row from ANY table to prove connection. 
        return await supabase.from('niches').select('id').limit(1)
    })

    if (error) {
        return { status: 'FAIL', latency_ms: latency, message: `Connection error: ${error.message}` }
    }

    if (result && result.error) {
        if (result.error.code === '42P01') { // undefined_table
            return { status: 'WARN', latency_ms: latency, message: 'Connected, but "niches" table missing.', details: result.error }
        }
        // 400 likely means URL/Key is invalid placeholder
        if (result.error.message.includes('fetch failed') || result.error.code === 'PGRST301') {
            return { status: 'FAIL', latency_ms: latency, message: `Auth/Connection failed: ${result.error.message}` }
        }
        return { status: 'FAIL', latency_ms: latency, message: `Query error: ${result.error.message}`, details: result.error }
    }

    return { status: 'PASS', latency_ms: latency, message: 'Connected and verified read access.' }
}

/**
 * C. GitHub API
 */
async function checkGithub(): Promise<DiagnosticResult> {
    const token = process.env.GITHUB_TOKEN

    const { result, latency, error } = await measure(async () => {
        const res = await fetch('https://api.github.com/rate_limit', {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Accept': 'application/vnd.github.v3+json'
            }
        })
        if (!res.ok) throw new Error(`Status ${res.status}: ${await res.text()}`)
        return await res.json()
    })

    if (error) return { status: 'FAIL', latency_ms: latency, message: error.message }

    const remaining = result?.rate?.remaining
    return {
        status: remaining > 0 ? 'PASS' : 'WARN',
        latency_ms: latency,
        message: remaining > 0 ? `Rate limit OK (${remaining} remaining)` : 'Rate limit exhausted',
        details: { limit: result?.rate?.limit, remaining }
    }
}

/**
 * D. Product Hunt API
 */
async function checkProductHunt(): Promise<DiagnosticResult> {
    const token = process.env.PRODUCTHUNT_TOKEN
    const query = `{ posts(first: 1) { edges { node { id name } } } }`

    const { result, latency, error } = await measure(async () => {
        const res = await fetch('https://api.producthunt.com/v2/api/graphql', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json',
            },
            body: JSON.stringify({ query })
        })
        if (!res.ok) throw new Error(`Status ${res.status}: ${await res.text()}`)
        return await res.json()
    })

    if (error) return { status: 'FAIL', latency_ms: latency, message: error.message }
    if (result.errors) return { status: 'FAIL', latency_ms: latency, message: 'GraphQL Error', details: result.errors }

    const postName = result?.data?.posts?.edges?.[0]?.node?.name
    return {
        status: 'PASS',
        latency_ms: latency,
        message: postName ? `Fetched post: ${postName}` : 'Auth OK, but no posts found'
    }
}

/**
 * E. Hacker News (Firebase)
 */
async function checkHackerNews(): Promise<DiagnosticResult> {
    const { result, latency, error } = await measure(async () => {
        // Fetch topstories (IDs only) - remove limitToFirst param which is for client libs
        const res = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json')
        if (!res.ok) throw new Error(`Status ${res.status}`)
        const ids = await res.json()
        if (!ids || ids.length === 0) throw new Error('No stories returned')
        return ids[0]
    })

    if (error) return { status: 'FAIL', latency_ms: latency, message: error.message }

    return { status: 'PASS', latency_ms: latency, message: `Fetched top story ID: ${result}` }
}

/**
 * F. Google Trends
 */
async function checkGoogleTrends(): Promise<DiagnosticResult> {
    const { result, latency, error } = await measure(async () => {
        const endDate = new Date()
        const startDate = new Date()
        startDate.setDate(startDate.getDate() - 30)

        try {
            const res = await googleTrends.interestOverTime({
                keyword: 'javascript',
                startTime: startDate,
                endTime: endDate,
            })
            return JSON.parse(res)
        } catch (e: unknown) {
            // Check if response was HTML (blocked)
            const msg = e instanceof Error ? e.message : String(e)
            if (msg.includes('Unexpected token')) {
                throw new Error('Google Trends returned HTML (likely rate limited/blocked)')
            }
            throw e
        }
    })

    if (error) {
        // Warn instead of Fail for Google Trends as it's often blocked on servers
        return {
            status: 'WARN',
            latency_ms: latency,
            message: `Google Trends Blocked/Failed: ${error.message}`
        }
    }

    // Check if we got timeline data
    if (!result?.default?.timelineData) {
        return { status: 'WARN', latency_ms: latency, message: 'Response parsed but no timelineData.' }
    }

    return { status: 'PASS', latency_ms: latency, message: `Fetched ${result.default.timelineData.length} points` }
}

/**
 * G. OpenAI (GPT-5 Nano)
 */
async function checkOpenAI(): Promise<DiagnosticResult> {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) return { status: 'FAIL', latency_ms: 0, message: 'OPENAI_API_KEY missing' }

    const openai = new OpenAI({ apiKey })

    const { result, latency, error } = await measure(async () => {
        return await openai.chat.completions.create({
            model: "gpt-5-nano", // As configured in the app
            messages: [
                { role: "user", content: "Return JSON: { \"status\": \"ok\" }" }
            ],
            response_format: { type: "json_object" },
            temperature: 1
        })
    })

    if (error) return { status: 'FAIL', latency_ms: latency, message: error.message }

    // Validate output
    try {
        const content = result?.choices[0]?.message?.content
        if (!content) throw new Error('Empty response content')
        JSON.parse(content) // Ensure valid JSON
        return { status: 'PASS', latency_ms: latency, message: 'Valid JSON response received' }
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e)
        return { status: 'FAIL', latency_ms: latency, message: `Invalid JSON response: ${msg}` }
    }
}

export async function runDiagnostics(): Promise<DiagnosticsReport> {
    const envCheck = checkEnvironment()

    // Run service probes in parallel
    const [sup, git, ph, hn, gt, ai] = await Promise.all([
        checkSupabase(),
        checkGithub(),
        checkProductHunt(),
        checkHackerNews(),
        checkGoogleTrends(),
        checkOpenAI()
    ])

    const checks = {
        env_vars: envCheck,
        supabase: sup,
        github: git,
        producthunt: ph,
        hackernews: hn,
        googletrends: gt,
        openai: ai
    }

    const hasFailure = Object.values(checks).some(c => c.status === 'FAIL')
    const hasWarn = Object.values(checks).some(c => c.status === 'WARN')

    const overallStatus = hasFailure ? 'FAIL' : (hasWarn ? 'WARN' : 'PASS')

    return {
        status: overallStatus,
        timestamp: new Date().toISOString(),
        environment: {
            node_version: process.version,
            region: process.env.VERCEL_REGION || 'local'
        },
        checks
    }
}

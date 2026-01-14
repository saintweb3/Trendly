"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Container } from "@/components/ui/Container"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ArrowRight, Clock, TrendingUp, Sparkles } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/components/auth/AuthContext"
import { supabase } from "@/lib/supabase/client"

export default function PredictPage() {
    const router = useRouter()
    const { user, session } = useAuth()
    const [isLoading, setIsLoading] = useState(false)
    const [progressMessage, setProgressMessage] = useState("")
    const [progressLog, setProgressLog] = useState<string[]>([])
    const [niche, setNiche] = useState("")
    const [timeframe, setTimeframe] = useState("30d")

    const handleGenerate = async () => {
        if (!user) {
            router.push('/login?next=/predict')
            return
        }
        if (!niche) return
        setIsLoading(true)
        setProgressLog([]) // Reset log
        setProgressMessage("Initializing...")

        try {
            // Ensure fresh session
            const { data: { session: freshSession } } = await supabase.auth.getSession()
            const token = freshSession?.access_token || session?.access_token

            if (!token) {
                alert("Authentication missing. Please log in again.")
                router.push('/login')
                return
            }

            const res = await fetch('/api/forecast', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ niche, timeframe_days: 30 })
            })

            if (!res.ok) {
                const err = await res.json()
                if (res.status === 429) {
                    alert('Rate limit exceeded. Please wait a moment.')
                } else {
                    alert(`Error: ${err.error || 'Failed to generate forecast'}`)
                }
                setIsLoading(false)
                return
            }

            // Check if existing JSON response (cached)
            const contentType = res.headers.get('content-type')
            if (contentType && contentType.includes('application/json')) {
                // Cached response
                await res.json() // Consume body
                router.push(`/results?niche=${encodeURIComponent(niche)}`)
                return
            }

            // Streaming response
            const reader = res.body?.getReader()
            const decoder = new TextDecoder()

            if (!reader) throw new Error("No reader available")

            while (true) {
                const { done, value } = await reader.read()
                if (done) break

                const chunk = decoder.decode(value)
                const lines = chunk.split('\n').filter(Boolean)

                for (const line of lines) {
                    try {
                        const event = JSON.parse(line)
                        if (event.type === 'progress') {
                            setProgressMessage(event.data)
                            setProgressLog(prev => [...prev, event.data])
                        } else if (event.type === 'result') {
                            // Success!
                            router.push(`/results?niche=${encodeURIComponent(niche)}`)
                            return
                        } else if (event.type === 'error') {
                            throw new Error(event.data)
                        }
                    } catch (e) {
                        console.error("Failed to parse chunk", e)
                    }
                }
            }

        } catch (e: unknown) {
            console.error(e)
            const msg = e instanceof Error ? e.message : 'Something went wrong.'
            alert(msg)
            setIsLoading(false)
        }
    }

    const examples = ["Local-first SaaS", "Backend-as-a-service", "Open-source CRM", "Internal Developer Platforms"]
    const recentForecasts = ["React Server Components", "Vector Databases", "Edge Runtime", "WASM", "DevSecOps"]
    const popularNiches = [
        { title: "Vector Databases", growth: "+142%" },
        { title: "WASM Runtimes", growth: "+89%" },
        { title: "Open Source Auth", growth: "+210%" },
        { title: "Rust UI Frameworks", growth: "+165%" },
    ]

    return (
        <main className="min-h-screen pb-20 pt-24">
            <Container className="max-w-7xl">
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-12">

                    {/* Main Column */}
                    <div className="lg:col-span-3 space-y-12">

                        {/* Header */}
                        <div className="space-y-4">
                            <h1 className="text-4xl font-bold tracking-tighter sm:text-5xl lg:text-6xl bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70">
                                Generate Forecast
                            </h1>
                            <p className="text-xl text-muted-foreground max-w-2xl">
                                Enter a developer-focused niche, tooling category, or workflow to analyze adoption signals.
                            </p>
                        </div>

                        {/* Input Section */}
                        <div className="space-y-6">
                            <div className={cn(
                                "relative group rounded-2xl border border-white/10 bg-card/30 backdrop-blur-md transition-all duration-300",
                                "focus-within:border-accent/50 focus-within:shadow-[0_0_30px_-5px_hsl(var(--accent)/0.3)]"
                            )}>
                                <div className="absolute inset-0 bg-gradient-to-br from-accent/5 to-transparent rounded-2xl opacity-50 pointer-events-none" />

                                <div className="p-8 space-y-8">
                                    <div className="space-y-2">
                                        <label className="text-xs uppercase tracking-widest text-muted-foreground font-semibold ml-1">
                                            Target Ecosystem or Toolchain
                                        </label>
                                        <input
                                            type="text"
                                            value={niche}
                                            onChange={(e) => setNiche(e.target.value)}
                                            placeholder="e.g. AI dev tooling"
                                            className="w-full bg-transparent text-4xl md:text-5xl font-bold tracking-tight text-foreground placeholder:text-white/10 outline-none border-none py-2"
                                            onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
                                        />
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        {examples.map((ex) => (
                                            <button
                                                key={ex}
                                                onClick={() => setNiche(ex)}
                                                className="px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/5 text-sm text-muted-foreground hover:text-accent transition-colors mb-2"
                                            >
                                                + {ex}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="flex flex-col md:flex-row items-center justify-between gap-6 pt-4 border-t border-white/5">
                                        <div className="flex items-center gap-4 w-full md:w-auto">
                                            <span className="text-sm text-muted-foreground whitespace-nowrap">Timeframe:</span>
                                            <div className="flex bg-white/5 rounded-lg p-1 border border-white/5">
                                                {['7d', '14d', '30d'].map((t) => (
                                                    <button
                                                        key={t}
                                                        onClick={() => setTimeframe(t)}
                                                        className={cn(
                                                            "px-4 py-1.5 rounded-md text-sm font-medium transition-all",
                                                            timeframe === t
                                                                ? "bg-accent/20 text-accent shadow-sm"
                                                                : "text-muted-foreground hover:text-foreground"
                                                        )}
                                                    >
                                                        {t}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <Button
                                            size="lg"
                                            className="w-full md:w-auto bg-accent text-accent-foreground hover:bg-accent/90 shadow-[0_0_20px_-5px_hsl(var(--accent))] h-12 px-8 text-lg"
                                            onClick={handleGenerate}
                                            disabled={isLoading || !niche}
                                        >
                                            {isLoading ? (
                                                <span className="flex items-center gap-2">
                                                    <Sparkles className="h-4 w-4 animate-spin" /> Analyzing...
                                                </span>
                                            ) : (
                                                <span className="flex items-center gap-2">
                                                    Generate Forecast <ArrowRight className="h-5 w-5" />
                                                </span>
                                            )}
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            {/* Loading Skeleton Overlays or Results Placeholder would go here */}
                            {isLoading && (
                                <div className="space-y-4 animate-in fade-in duration-700">
                                    <div className="bg-card/40 border border-white/10 rounded-xl p-6 backdrop-blur-md">
                                        <div className="flex items-center gap-3 mb-4">
                                            <Sparkles className="h-5 w-5 text-accent animate-pulse" />
                                            <span className="text-lg font-medium text-foreground">{progressMessage || "Starting analysis..."}</span>
                                        </div>

                                        <div className="h-48 overflow-y-auto font-mono text-xs text-muted-foreground space-y-1 p-4 bg-black/40 rounded-lg border border-white/5 no-scrollbar">
                                            {progressLog.map((log, i) => (
                                                <div key={i} className="animate-in slide-in-from-left-2 duration-300">
                                                    <span className="text-accent/50 mr-2">➜</span>
                                                    {log}
                                                </div>
                                            ))}
                                            <div className="animate-pulse">_</div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-4 opacity-50">
                                        <Skeleton className="h-32 w-full rounded-xl bg-white/5" />
                                        <Skeleton className="h-32 w-full rounded-xl bg-white/5" />
                                        <Skeleton className="h-32 w-full rounded-xl bg-white/5" />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Popular Niches Grid */}
                        <div className="space-y-6 pt-12">
                            <div className="flex items-center gap-2 text-muted-foreground">
                                <TrendingUp className="h-5 w-5 text-accent" />
                                <h2 className="text-lg font-semibold tracking-tight text-foreground">Trending Verticals</h2>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {popularNiches.map((item, i) => (
                                    <div
                                        key={i}
                                        onClick={() => {
                                            setNiche(item.title)
                                            window.scrollTo({ top: 0, behavior: 'smooth' })
                                        }}
                                        className="group cursor-pointer flex items-center justify-between p-6 rounded-xl border border-white/5 bg-card/20 hover:bg-card/40 hover:border-accent/20 transition-all"
                                    >
                                        <span className="font-medium text-lg group-hover:text-accent transition-colors">{item.title}</span>
                                        <span className="text-accent/80 font-mono text-sm bg-accent/10 px-2 py-1 rounded">{item.growth}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                    </div>

                    {/* Right Rail (Sidebar) */}
                    <div className="hidden lg:block space-y-8 pl-8 border-l border-white/5 border-dashed">
                        <div className="space-y-4">
                            <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                <Clock className="h-4 w-4" /> Recent
                            </h3>
                            <div className="space-y-1">
                                {recentForecasts.map((item, i) => (
                                    <div
                                        key={i}
                                        className="group flex items-center justify-between py-3 border-b border-white/5 border-dashed last:border-0 hover:bg-white/5 px-2 -mx-2 rounded transition-colors cursor-pointer"
                                    >
                                        <span className="text-sm font-medium text-foreground/80 group-hover:text-foreground">{item}</span>
                                        <ArrowRight className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all" />
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="p-6 rounded-xl bg-gradient-to-br from-accent/10 to-transparent border border-accent/20">
                            <h4 className="font-bold text-accent mb-2">Pro Tip</h4>
                            <p className="text-sm text-muted-foreground leading-relaxed">
                                Use specific modifiers like &quot;Open source alternatives to X&quot; or &quot;Self-hosted Y&quot; for higher fidelity signals.
                            </p>
                        </div>
                    </div>

                </div>
            </Container>
        </main>
    )
}

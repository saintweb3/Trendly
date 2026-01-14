"use client"

import Link from "next/link"
import { TrendingUp, Zap, Radio, CheckCircle, Database, GitBranch } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Container } from "@/components/ui/Container"
import { ForecastCard } from "@/components/dashboard/ForecastCard"
import { DotPattern } from "@/components/ui/DotPattern"
import { RecentForecast } from "@/lib/query/getRecentForecasts"

interface LandingViewProps {
    recentForecasts: RecentForecast[]
}

export function LandingView({ recentForecasts }: LandingViewProps) {
    // Map recent forecasts to hero and grid
    const heroForecast = recentForecasts[0]
    const gridForecasts = recentForecasts.slice(1, 4)

    // Helper to format vectors for ForecastCard
    const formatVectors = (vectors: Record<string, unknown>[]) => {
        return (vectors || []).slice(0, 3).map((v: Record<string, unknown>) => ({
            name: (v.title as string) || 'Signal',
            growth: v.signal_strength ? `+${v.signal_strength}%` : 'High',
            data: [20, 35, 45, 60, 55, 80, 85] // Fallback sparkline
        }))
    }

    return (
        <main className="relative min-h-screen overflow-x-hidden">
            <DotPattern />

            {/* Hero Section */}
            <section className="relative pt-32 pb-20 md:pt-48 md:pb-32 overflow-hidden">
                <Container>
                    <div className="grid lg:grid-cols-2 gap-12 items-center">
                        <div className="space-y-8 relative z-10">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neon-blue/10 border border-neon-blue/20 text-neon-blue text-xs font-medium tracking-wide uppercase">
                                <span className="relative flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-neon-blue opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-neon-blue"></span>
                                </span>
                                Trendly v2.0 Live
                            </div>

                            <h1 className="text-5xl md:text-7xl font-bold tracking-tight text-white leading-[1.1]">
                                Build at the <br />
                                <span className="text-transparent bg-clip-text bg-gradient-to-r from-neon-blue to-neon-cyan">inflection point.</span>
                            </h1>

                            <p className="text-lg md:text-xl text-muted-foreground max-w-lg border-l-2 border-white/10 pl-6 leading-relaxed">
                                Trendly decomposes broad niches into buildable product subcategories, surfacing adoption signals before a market is crowded.
                            </p>

                            <div className="flex flex-col sm:flex-row gap-4 items-start pt-4">
                                <Button size="lg" className="h-14 px-8 text-base bg-neon-blue hover:bg-neon-blue/90 text-white rounded-full shadow-[0_0_30px_-10px_#3A4EFF]" asChild>
                                    <Link href="/login?next=/predict">
                                        Start Forecasting
                                    </Link>
                                </Button>
                                <Button size="lg" variant="outline" className="h-14 px-8 text-base border-white/10 hover:bg-white/5 rounded-full" asChild>
                                    <Link href="/method">
                                        Read Methodology
                                    </Link>
                                </Button>
                            </div>

                            {/* Stats Bar */}
                            <div className="grid grid-cols-3 gap-8 pt-12 border-t border-white/5">
                                <div>
                                    <h4 className="text-3xl font-mono text-white">4-7</h4>
                                    <p className="text-sm text-muted-foreground mt-1">Niche Decompositions</p>
                                </div>
                                <div>
                                    <h4 className="text-3xl font-mono text-neon-cyan">GPT-5</h4>
                                    <p className="text-sm text-muted-foreground mt-1">Insight Engine</p>
                                </div>
                                <div>
                                    <h4 className="text-3xl font-mono text-white">Live</h4>
                                    <p className="text-sm text-muted-foreground mt-1">Cross-Signal Data</p>
                                </div>
                            </div>
                        </div>

                        {/* Visual Element */}
                        <div className="relative hidden lg:block perspective-[2000px] z-0">
                            <div className="absolute inset-0 bg-neon-blue/20 blur-[100px] rounded-full"></div>
                            <div className="relative transform rotate-y-[-12deg] rotate-x-[5deg] transition-transform duration-1000 hover:rotate-y-0 hover:rotate-x-0">
                                {heroForecast ? (
                                    <ForecastCard
                                        title={heroForecast.display_name}
                                        confidence={heroForecast.confidence}
                                        vectors={formatVectors(heroForecast.vectors)}
                                        className="border-neon-blue/30 shadow-[0_0_60px_-20px_rgba(58,78,255,0.3)] bg-void-light/80 backdrop-blur-xl"
                                    />
                                ) : (
                                    <ForecastCard
                                        title="Agentic Infrastructure"
                                        confidence={92}
                                        vectors={[
                                            { name: "Context Maintenance", growth: "+412%", data: [10, 25, 45, 30, 60, 85, 90] },
                                            { name: "Self-healing Code", growth: "+124%", data: [20, 35, 40, 50, 45, 60, 75] },
                                        ]}
                                        className="border-neon-blue/30 shadow-[0_0_60px_-20px_rgba(58,78,255,0.3)] bg-void-light/80 backdrop-blur-xl"
                                    />
                                )}
                                {/* Decorative Elements around card */}
                                <div className="absolute -top-12 -right-12 p-4 bg-void-light border border-white/10 rounded-2xl shadow-xl flex items-center gap-3">
                                    <div className="bg-neon-orange/20 p-2 rounded-lg text-neon-orange">
                                        <TrendingUp className="h-6 w-6" />
                                    </div>
                                    <div>
                                        <div className="text-xs text-muted-foreground">Signal Detected</div>
                                        <div className="font-bold text-white">Active Growth</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </Container>
            </section>

            {/* Constellation Section */}
            <section className="py-24 bg-void-light/50 border-y border-white/5 relative overflow-hidden">
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:4rem_4rem]"></div>
                <Container>
                    <div className="relative z-10 max-w-4xl">
                        <h2 className="text-4xl md:text-6xl text-white mb-6 font-serif">
                            Beyond <br />
                            <span className="text-neon-orange italic">the dashboard</span>
                        </h2>
                        <div className="h-1 w-32 bg-neon-orange mb-8"></div>

                        <p className="text-xl text-muted-foreground leading-relaxed">
                            Trendly uses <strong>Domain Decomposition</strong> to analyze specific, buildable product categories. We correlate GitHub persistence, ProductHunt density, and HackerNews sentiment to find high Build Pressure—where pain meets momentum.
                        </p>
                    </div>

                    <div className="grid md:grid-cols-3 gap-8 mt-16">
                        {[
                            { title: "Domain Decomposition", desc: "Break broad niche markets (e.g. 'Auth') into actionable sub-sectors using GPT-5 Nano.", icon: GitBranch },
                            { title: "Build Pressure Signal", desc: "Surface high-pain domains where existing tools are failing, regardless of novelty.", icon: Database },
                            { title: "Grounded Insights", desc: "Every breakout comes with AI-distilled 'Who it's for' and 'What to build' summaries.", icon: Zap },
                        ].map((feature, i) => (
                            <div key={i} className="group p-8 border border-white/5 bg-void hover:border-neon-blue/30 transition-all duration-300 relative overflow-hidden">
                                <div className="absolute inset-px bg-void z-0"></div>
                                <div className="relative z-10">
                                    <div className="mb-6 p-3 bg-neon-blue/5 w-fit rounded-xl text-neon-blue group-hover:scale-110 transition-transform">
                                        <feature.icon className="h-6 w-6" />
                                    </div>
                                    <h3 className="text-xl font-bold text-white mb-3">{feature.title}</h3>
                                    <p className="text-muted-foreground">{feature.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </Container>
            </section>

            {/* Security/Trust Section */}
            <section className="py-24 relative">
                <Container>
                    <div className="grid lg:grid-cols-2 gap-16 items-center">
                        <div className="relative">
                            <div className="absolute inset-0 bg-neon-cyan/20 blur-[80px] rounded-full"></div>
                            <div className="relative border border-white/10 bg-void p-8 rounded-3xl">
                                <h3 className="text-2xl font-bold mb-6 font-serif text-white">Evidence-Based Forecasting</h3>
                                <ul className="space-y-4">
                                    {[
                                        "Multi-vector Signal Confirmation",
                                        "Grounded Competitor Analysis (OSS + SaaS)",
                                        "Build Pressure & Pain Point Calibration",
                                        "Developer-first Sentiment Analysis"
                                    ].map((item, i) => (
                                        <li key={i} className="flex items-center gap-3 text-muted-foreground">
                                            <CheckCircle className="h-5 w-5 text-neon-cyan shrink-0" />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>

                        <div className="space-y-6">
                            <h2 className="text-4xl md:text-5xl font-bold text-white">
                                Built for the <br />
                                <span className="text-neon-blue">modern builder.</span>
                            </h2>
                            <p className="text-lg text-muted-foreground">
                                We don&apos;t invent trends. We locate them using live telemetry from the tools developers are actually creating and using today.
                            </p>

                            <div className="grid grid-cols-2 gap-4 pt-4">
                                <div className="p-4 rounded-lg bg-white/5 border border-white/5">
                                    <Database className="h-6 w-6 text-neon-blue mb-2" />
                                    <div className="font-bold text-white">40+</div>
                                    <div className="text-xs text-muted-foreground">Data Sources</div>
                                </div>
                                <div className="p-4 rounded-lg bg-white/5 border border-white/5">
                                    <Radio className="h-6 w-6 text-neon-orange mb-2" />
                                    <div className="font-bold text-white">Real-time</div>
                                    <div className="text-xs text-muted-foreground">Monitoring</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </Container>
            </section>

            {/* Live Signals Section */}
            <section className="py-24 relative overflow-hidden bg-void-light/30 border-t border-white/5">
                <div className="absolute inset-x-0 bottom-0 top-1/2 bg-gradient-to-t from-neon-blue/5 to-transparent"></div>

                <Container>
                    <div className="flex flex-col items-center text-center mb-16 space-y-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neon-orange/10 border border-neon-orange/20 text-neon-orange text-xs font-medium tracking-wide uppercase">
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-neon-orange opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-neon-orange"></span>
                            </span>
                            Recent Forecasts
                        </div>
                        <h2 className="text-3xl font-bold tracking-tight sm:text-5xl font-serif text-white">Live Intelligence</h2>
                        <p className="text-muted-foreground max-w-2xl text-lg">
                            Real-time analysis from our builder network.
                        </p>
                    </div>

                    <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3 max-w-6xl mx-auto">
                        {gridForecasts.length > 0 ? (
                            gridForecasts.map((f) => (
                                <ForecastCard
                                    key={f.id}
                                    title={f.display_name}
                                    timestamp={new Date(f.created_at).toLocaleDateString('en-US')}
                                    confidence={f.confidence}
                                    vectors={formatVectors(f.vectors)}
                                    className="bg-card/50 border-white/5 hover:border-neon-blue/40"
                                />
                            ))
                        ) : (
                            <>
                                <ForecastCard
                                    title="Agentic IDEs"
                                    timestamp="Jan 13, 2026"
                                    confidence={88}
                                    vectors={[
                                        { name: "Context Maintenance", growth: "+412%", data: [10, 25, 45, 30, 60, 85, 90] },
                                        { name: "Self-healing Code", growth: "+124%", data: [20, 35, 40, 50, 45, 60, 75] },
                                    ]}
                                    className="bg-card/50 border-white/5 hover:border-neon-blue/40"
                                />
                                <ForecastCard
                                    title="Sustainable Compute"
                                    timestamp="Jan 12, 2026"
                                    confidence={92}
                                    vectors={[
                                        { name: "Carbon-aware Jobs", growth: "+210%", data: [30, 40, 45, 55, 70, 80, 95] },
                                        { name: "Grid-responsive K8s", growth: "+150%", data: [25, 30, 50, 60, 65, 80, 85] },
                                    ]}
                                    className="bg-card/50 border-white/5 hover:border-neon-blue/40"
                                />
                                <ForecastCard
                                    title="DeSci Compute"
                                    timestamp="Live Now"
                                    confidence={78}
                                    vectors={[
                                        { name: "Verifiable Inference", growth: "+305%", data: [5, 10, 20, 60, 55, 80, 95] },
                                        { name: "Compute Markets", growth: "+110%", data: [40, 42, 45, 48, 55, 60, 65] },
                                    ]}
                                    className="bg-card/50 border-white/5 hover:border-neon-blue/40 hidden lg:block"
                                />
                            </>
                        )}
                    </div>
                </Container>
            </section>
        </main>
    )
}

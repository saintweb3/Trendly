"use client"

import { useState } from "react"
import Link from "next/link"
import { Container } from "@/components/ui/Container"
import { Button } from "@/components/ui/button"
import { ForecastCard } from "@/components/dashboard/ForecastCard"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { ArrowRight, Sparkles } from "lucide-react"

// Mock Data
const forecasts = [
    {
        id: 1,
        category: "AI",
        title: "Agentic Auth",
        confidence: 90,
        vectors: [
            { name: "Wallet-as-a-Service", growth: "+412%", data: [10, 25, 45, 80, 85, 90, 95] },
            { name: "Session Replay", growth: "+124%", data: [20, 35, 50, 60, 70, 80, 85] },
            { name: "Action Perms", growth: "+89%", data: [15, 20, 30, 40, 50, 60, 70] },
        ]
    },
    {
        id: 2,
        category: "Devtools",
        title: "Rust Cloud Native",
        confidence: 85,
        vectors: [
            { name: "Axum Adoption", growth: "+150%", data: [20, 30, 40, 55, 65, 80, 90] },
            { name: "Unikernels", growth: "+95%", data: [10, 25, 35, 45, 50, 60, 75] },
            { name: "Shuttle integration", growth: "+76%", data: [5, 10, 20, 30, 45, 55, 65] },
        ]
    },
    {
        id: 3,
        category: "No-code",
        title: "Internal Dashboards",
        confidence: 78,
        vectors: [
            { name: "Retool Extensions", growth: "+110%", data: [30, 40, 50, 60, 65, 70, 75] },
            { name: "SQL-to-Chart", growth: "+205%", data: [15, 30, 55, 70, 80, 90, 95] },
            { name: "Self-hosted options", growth: "+60%", data: [40, 45, 50, 55, 60, 65, 70] },
        ]
    },
    {
        id: 4,
        category: "Design",
        title: "Spatial Typography",
        confidence: 92,
        vectors: [
            { name: "VisionOS Kits", growth: "+320%", data: [5, 15, 40, 70, 85, 90, 98] },
            { name: "Spline 3D Embeds", growth: "+140%", data: [10, 20, 35, 50, 65, 75, 85] },
            { name: "SDF Rendering", growth: "+85%", data: [15, 25, 30, 40, 50, 60, 70] },
        ]
    },
    {
        id: 5,
        category: "Open-source",
        title: "Local LLM Inference",
        confidence: 95,
        vectors: [
            { name: "GGUF Format", growth: "+450%", data: [10, 30, 60, 80, 90, 95, 100] },
            { name: "Ollama Desktop", growth: "+180%", data: [20, 35, 50, 65, 75, 85, 90] },
            { name: "Apple Silicon Ops", growth: "+120%", data: [5, 15, 25, 40, 55, 70, 80] },
        ]
    },
    {
        id: 6,
        category: "AI",
        title: "Generative Video UI",
        confidence: 88,
        vectors: [
            { name: "Dynamic Onboarding", growth: "+290%", data: [15, 30, 55, 75, 80, 85, 95] },
            { name: "Personalized Demos", growth: "+160%", data: [10, 20, 35, 50, 65, 80, 90] },
            { name: "Real-time Avatar", growth: "+110%", data: [20, 35, 50, 60, 70, 80, 85] },
        ]
    },
    {
        id: 7,
        category: "Design",
        title: "Linear-style Grids",
        confidence: 65,
        vectors: [
            { name: "Bento Layouts", growth: "+80%", data: [50, 55, 60, 65, 70, 75, 80] },
            { name: "Dark Mode Defaults", growth: "+110%", data: [30, 40, 50, 60, 75, 85, 90] },
            { name: "Glassmorphism 2.0", growth: "+70%", data: [40, 45, 50, 55, 60, 65, 70] },
        ]
    },
    {
        id: 8,
        category: "Devtools",
        title: "WASM at Edge",
        confidence: 82,
        vectors: [
            { name: "Cloudflare Workers", growth: "+195%", data: [10, 25, 45, 65, 80, 90, 95] },
            { name: "Browser Containers", growth: "+130%", data: [20, 35, 50, 60, 70, 80, 90] },
            { name: "Rust/WASI", growth: "+155%", data: [15, 30, 45, 60, 75, 85, 95] },
        ]
    }
]

const categories = ["All", "AI", "Devtools", "No-code", "Design", "Open-source"]

export default function ExplorePage() {
    const [activeFilter, setActiveFilter] = useState("All")
    const [selectedItem, setSelectedItem] = useState<(typeof forecasts)[0] | null>(null)

    const filteredItems = activeFilter === "All"
        ? forecasts
        : forecasts.filter(item => item.category === activeFilter)

    return (
        <main className="min-h-screen pb-20 pt-24">
            <Container className="max-w-7xl space-y-12">
                {/* Header */}
                <div className="space-y-4 text-center max-w-2xl mx-auto">
                    <h1 className="text-4xl font-bold tracking-tighter sm:text-5xl lg:text-6xl">
                        Explore Trends
                    </h1>
                    <p className="text-xl text-muted-foreground">
                        Browse our curated library of breakout niches and market shifts.
                    </p>
                </div>

                {/* Filters */}
                <div className="flex flex-wrap gap-2 justify-center">
                    {categories.map((cat) => (
                        <Button
                            key={cat}
                            variant={activeFilter === cat ? "default" : "outline"}
                            onClick={() => setActiveFilter(cat)}
                            className={`rounded-full px-6 transition-all ${activeFilter === cat
                                ? "bg-accent text-accent-foreground hover:bg-accent/90"
                                : "border-white/10 hover:bg-white/5 hover:text-accent hover:border-accent/20"
                                }`}
                        >
                            {cat}
                        </Button>
                    ))}
                </div>

                {/* Grid */}
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    {filteredItems.map((item) => (
                        <div
                            key={item.id}
                            onClick={() => setSelectedItem(item)}
                            className="cursor-pointer group relative hover:-translate-y-1 transition-transform duration-300"
                        >
                            <div className="absolute inset-0 bg-accent/20 blur-xl opacity-0 group-hover:opacity-40 transition-opacity rounded-xl" />
                            <ForecastCard
                                {...item}
                                className="relative bg-card/50 pointer-events-none" // Disable inner interactions
                            />
                        </div>
                    ))}
                </div>
            </Container>

            {/* Detail Dialog */}
            <Dialog open={!!selectedItem} onOpenChange={(open) => !open && setSelectedItem(null)}>
                <DialogContent className="max-w-2xl bg-black/90 border-white/10 backdrop-blur-xl p-0 overflow-hidden gap-0">
                    {selectedItem && (
                        <div className="relative">
                            <div className="absolute inset-0 bg-gradient-to-b from-accent/10 to-transparent pointer-events-none h-64" />

                            <div className="p-8 pb-0 space-y-6 relative z-10">
                                <DialogHeader>
                                    <div className="flex items-center gap-2 mb-2">
                                        <Badge variant="outline" className="border-accent/30 text-accent bg-accent/10">{selectedItem.category}</Badge>
                                        <span className="text-sm text-muted-foreground flex items-center gap-1">
                                            <Sparkles className="h-3 w-3" /> 98% Integrity Score
                                        </span>
                                    </div>
                                    <DialogTitle className="text-3xl font-bold tracking-tight">{selectedItem.title}</DialogTitle>
                                    <DialogDescription className="text-lg text-muted-foreground">
                                        Deep dive analysis into the {selectedItem.title} market ecosystem.
                                    </DialogDescription>
                                </DialogHeader>

                                <div className="grid gap-4 py-4">
                                    <div className="p-4 rounded-xl border border-white/5 bg-white/5 space-y-4">
                                        <h4 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground">Top Breakout Vectors</h4>
                                        <div className="space-y-3">
                                            {selectedItem.vectors.map((vec, i) => (
                                                <div key={i} className="flex items-center justify-between border-b border-white/5 last:border-0 pb-2 last:pb-0">
                                                    <span className="font-medium text-foreground">{vec.name}</span>
                                                    <span className="text-accent font-mono text-sm">{vec.growth}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="p-8 pt-4 flex justify-end gap-4 bg-background/50 border-t border-white/5 mt-4">
                                <Button variant="ghost" onClick={() => setSelectedItem(null)}>Close</Button>
                                <Button asChild className="bg-accent text-accent-foreground hover:bg-accent/90">
                                    <Link href={`/results?niche=${encodeURIComponent(selectedItem.title)}`}>
                                        Run full forecast <ArrowRight className="ml-2 h-4 w-4" />
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </main>
    )
}

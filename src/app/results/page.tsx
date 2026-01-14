import { Suspense } from "react"
import { supabase } from "@/lib/supabase/server"
import { ResultsView } from "@/components/dashboard/ResultsView"
import { redirect } from "next/navigation"

async function ResultsLoader({ niche }: { niche: string }) {
    // Fetch latest fresh forecast
    const slug = niche.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const { data: nicheRecord } = await supabase
        .from('niches')
        .select('id')
        .eq('slug', slug)
        .single()

    if (!nicheRecord) {
        // No niche, redirect to predict to generate
        redirect(`/predict?niche=${encodeURIComponent(niche)}`) // But predict page handles generation on click... 
        // Better: redirect to predict with auto-start? Or simple message.
        // For now, let's just let the view handle empty.
        return <div className="pt-24 text-center">No forecast found. Please generate one at <a href="/predict" className="text-accent underline">/predict</a>.</div>
    }

    const { data: forecast } = await supabase
        .from('forecasts')
        .select('*')
        .eq('niche_id', nicheRecord.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

    if (!forecast) {
        return <div className="pt-24 text-center">No forecast found. Please generate one at <a href="/predict" className="text-accent underline">/predict</a>.</div>
    }

    return <ResultsView niche={niche} data={forecast} />
}

export async function generateMetadata({ searchParams }: { searchParams: { niche?: string } }) {
    const niche = searchParams?.niche || 'Trend'

    // In a real app we might verify niche exists here too, but for speed we'll just parse the param
    // We could fetch confidence from DB here to be accurate, but if we want to be fast/stateless for the OG 
    // we can either let the OG route fetch it, or pass it if we have it in URL (we don't right now).
    // The OG route will likely just show the niche name if we don't pass confidence, or mock it? 
    // Plan update: Let's fetch the confidence quickly here since this is a server component logic 
    // that runs on page load / bot crawl.

    const slug = niche.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const { data: nicheRecord } = await supabase.from('niches').select('id').eq('slug', slug).single()

    let confidence = '??'

    if (nicheRecord) {
        const { data: forecast } = await supabase
            .from('forecasts')
            .select('confidence')
            .eq('niche_id', nicheRecord.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .single()
        if (forecast) {
            confidence = forecast.confidence.toString()
        }
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL
        ? process.env.NEXT_PUBLIC_APP_URL
        : process.env.VERCEL_URL
            ? `https://${process.env.VERCEL_URL}`
            : 'http://localhost:3000'

    const ogUrl = new URL(baseUrl)
    ogUrl.pathname = '/api/og'
    ogUrl.searchParams.set('title', niche)
    ogUrl.searchParams.set('confidence', confidence)

    return {
        title: `Forecast: ${niche} | Trendly`,
        description: `See the developer adoption forecast for ${niche}. Confidence: ${confidence}%`,
        openGraph: {
            images: [
                {
                    url: ogUrl.toString(),
                    width: 1200,
                    height: 630,
                },
            ],
        },
        twitter: {
            card: 'summary_large_image',
            title: `Forecast: ${niche}`,
            description: `Confidence Score: ${confidence}%`,
            images: [ogUrl.toString()],
        },
    }
}

export default function ResultsPage({ searchParams }: { searchParams: { niche?: string } }) {
    const niche = searchParams?.niche

    if (!niche) {
        redirect('/predict')
    }

    return (
        <Suspense fallback={<div className="min-h-screen pt-24 text-center text-muted-foreground animate-pulse">Loading Intelligence...</div>}>
            <ResultsLoader niche={niche} />
        </Suspense>
    )
}

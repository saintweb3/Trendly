import { getRecentForecasts } from "@/lib/query/getRecentForecasts"
import { LandingView } from "@/components/layout/LandingView"

export default async function LandingPage() {
    const recentForecasts = await getRecentForecasts(4)

    return <LandingView recentForecasts={recentForecasts} />
}

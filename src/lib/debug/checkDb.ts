import { supabase } from '@/lib/supabase/server'

export async function checkSchema() {
    console.log("Checking DB persistence...")

    // 1. Try to fetch a forecast directly by ID if we had one, but we don't.
    // 2. Insert a dummy forecast with user_id to see if it sticks

    const dummyId = '118d7dc6-d4f5-4688-9b16-8615fbc3efe7' // from logs

    const { data: niches } = await supabase.from('niches').select('id').limit(1)
    if (!niches || niches.length === 0) {
        console.log("No niches found to test with.")
        return
    }
    const nicheId = niches[0].id

    console.log("Attempting test insert for user:", dummyId)

    const { data, error } = await supabase.from('forecasts').insert({
        niche_id: nicheId,
        confidence: 50,
        vectors: [],
        signal_stack: {},
        x_post: "Test post",
        timeframe_days: 30,
        user_id: dummyId
    }).select()

    if (error) {
        console.error("Test Insert Error:", error)
    } else {
        console.log("Test Insert Success:", data)
    }
}

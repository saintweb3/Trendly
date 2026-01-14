import { ImageResponse } from 'next/og'

export const runtime = 'edge'

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url)

        // ?title=<niche>
        const title = searchParams.get('title')?.slice(0, 100) || 'Trend Forecast'
        const confidence = searchParams.get('confidence') || '---'

        return new ImageResponse(
            (
                <div
                    style={{
                        height: '100%',
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: '#0B0F19',
                        fontFamily: 'sans-serif',
                        position: 'relative',
                    }}
                >
                    {/* Background Grid Pattern (Simulated with CSS radial gradients) */}
                    <div
                        style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            backgroundImage: 'radial-gradient(circle at 25px 25px, rgba(255, 255, 255, 0.05) 2%, transparent 0%), radial-gradient(circle at 75px 75px, rgba(255, 255, 255, 0.05) 2%, transparent 0%)',
                            backgroundSize: '100px 100px',
                        }}
                    />

                    {/* Ambient Glows */}
                    <div
                        style={{
                            position: 'absolute',
                            top: '-20%',
                            left: '-10%',
                            width: '40%',
                            height: '40%',
                            background: '#3A4EFF',
                            filter: 'blur(150px)',
                            opacity: 0.4,
                        }}
                    />
                    <div
                        style={{
                            position: 'absolute',
                            bottom: '-20%',
                            right: '-10%',
                            width: '40%',
                            height: '40%',
                            background: '#FF7E5F',
                            filter: 'blur(150px)',
                            opacity: 0.3,
                        }}
                    />

                    {/* Glass Card */}
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '900px',
                            height: '450px',
                            borderRadius: '24px',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                            background: 'rgba(255, 255, 255, 0.03)',
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
                            padding: '60px',
                            gap: '40px',
                            position: 'relative',
                            zIndex: 10,
                        }}
                    >
                        {/* Left Side: Text Info */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', flex: 1 }}>
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '12px',
                                    fontSize: '24px',
                                    color: '#A1A1AA',
                                    textTransform: 'uppercase',
                                    letterSpacing: '2px',
                                    fontWeight: 600,
                                }}
                            >
                                Trend Forecast
                            </div>
                            <div
                                style={{
                                    fontSize: '72px',
                                    fontWeight: 900,

                                    lineHeight: '1.1',
                                    letterSpacing: '-2px',
                                    backgroundImage: 'linear-gradient(to right, #ffffff, #a1a1aa)',
                                    backgroundClip: 'text',
                                    color: 'transparent',
                                }}
                            >
                                {title}
                            </div>
                            <div
                                style={{
                                    fontSize: '24px',
                                    color: '#71717A',
                                    marginTop: '10px',
                                    fontWeight: 400,
                                    maxWidth: '80%',
                                }}
                            >
                                Driven by real-time signal analysis across GitHub and Hacker News.
                            </div>

                            {/* Tags */}
                            <div style={{ display: 'flex', gap: '12px', marginTop: 'auto' }}>
                                <div style={{
                                    padding: '8px 16px',
                                    border: '1px solid rgba(255,255,255,0.1)',
                                    borderRadius: '100px',
                                    color: '#A1A1AA',
                                    fontSize: '18px',
                                    background: 'rgba(255,255,255,0.05)'
                                }}>
                                    Signal Integrity: High
                                </div>
                                <div style={{
                                    padding: '8px 16px',
                                    border: '1px solid rgba(58, 78, 255, 0.2)',
                                    borderRadius: '100px',
                                    color: '#3A4EFF',
                                    fontSize: '18px',
                                    background: 'rgba(58, 78, 255, 0.05)'
                                }}>
                                    Verification: Locked
                                </div>
                            </div>
                        </div>

                        {/* Right Side: Score & Chart Graphic */}
                        <div
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderLeft: '1px solid rgba(255,255,255,0.1)',
                                paddingLeft: '60px',
                                height: '100%',
                            }}
                        >
                            <div
                                style={{
                                    fontSize: '160px',
                                    fontWeight: 900,
                                    color: '#FFFFFF',
                                    lineHeight: '1',
                                    letterSpacing: '-8px',
                                    textShadow: '0 0 40px rgba(58, 78, 255, 0.5)',
                                }}
                            >
                                {confidence}%
                            </div>
                            <div
                                style={{
                                    fontSize: '20px',
                                    color: '#3A4EFF',
                                    textTransform: 'uppercase',
                                    letterSpacing: '4px',
                                    marginTop: '10px',
                                    fontWeight: 700,
                                }}
                            >
                                Confidence
                            </div>
                        </div>
                    </div>

                    {/* Logo Bottom Right */}
                    <div
                        style={{
                            position: 'absolute',
                            bottom: '40px',
                            right: '40px',
                            fontSize: '24px',
                            fontWeight: 700,
                            color: 'white',
                            opacity: 0.5,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                        }}
                    >
                        Trendly.
                    </div>
                </div>
            ),
            {
                width: 1200,
                height: 630,
            },
        )
    } catch (e: unknown) {
        console.log(`${(e as Error).message}`)
        return new Response(`Failed to generate the image`, {
            status: 500,
        })
    }
}

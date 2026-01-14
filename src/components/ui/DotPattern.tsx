export const DotPattern = () => {
    return (
        <div className="absolute inset-x-0 top-0 -z-10 h-full w-full overflow-hidden">
            <div className="absolute inset-0 bg-void [mask-image:radial-gradient(ellipse_at_center,transparent_20%,black)]"></div>
            <div className="absolute inset-0 bg-dot-pattern opacity-20 [mask-image:radial-gradient(ellipse_at_top,white,transparent_75%)]"></div>
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] bg-neon-blue/20 blur-[120px] rounded-full opacity-40 mix-blend-screen pointer-events-none"></div>
        </div>
    )
}

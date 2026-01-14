declare module 'google-trends-api' {
    export function interestOverTime(options: {
        keyword: string | string[];
        startTime?: Date;
        endTime?: Date;
        geo?: string;
        hl?: string;
        timezone?: number;
        category?: number;
        property?: string;
    }): Promise<string>;

    // Add other functions if needed later
}

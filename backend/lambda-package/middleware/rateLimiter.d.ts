import { Request } from 'express';
export declare const apiLimiter: import("express-rate-limit").RateLimitRequestHandler;
export declare const authLimiter: import("express-rate-limit").RateLimitRequestHandler;
export declare const uploadLimiter: import("express-rate-limit").RateLimitRequestHandler;
export declare const adminLimiter: import("express-rate-limit").RateLimitRequestHandler;
export declare const getRateLimitStats: () => {
    totalRequests: number;
    blockedRequests: number;
    uniqueIPs: number;
    blockRate: string;
    requestsPerMinute: number;
    topOffenders: {
        identifier: string;
        violations: number;
    }[];
    uptime: number;
    lastReset: Date;
};
export declare const resetRateLimitStats: () => void;
export declare const checkRateLimitStatus: (req: Request) => {
    identifier: string;
    violations: number;
    penalty: number;
    isPenalized: boolean;
    status: string;
};
export declare const manualBlock: (identifier: string, reason?: string) => void;
export declare const clearPenalties: (identifier: string, reason?: string) => void;
export declare const getRateLimitConfig: () => {
    api: {
        windowMs: number;
        max: number;
        windowMinutes: number;
    };
    auth: {
        windowMs: number;
        max: number;
        windowMinutes: number;
    };
    upload: {
        windowMs: number;
        max: number;
        windowMinutes: number;
    };
    admin: {
        windowMs: number;
        max: number;
        windowMinutes: number;
    };
};

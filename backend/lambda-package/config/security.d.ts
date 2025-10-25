interface CSPDirectives {
    [key: string]: string[] | boolean | null;
}
interface HelmetCSPDirectives {
    [key: string]: string[] | boolean;
}
interface SecurityConfig {
    csp: CSPDirectives;
    hsts: {
        maxAge: number;
        includeSubDomains: boolean;
        preload: boolean;
    };
    rateLimit: {
        windowMs: number;
        max: number;
        skipSuccessfulRequests: boolean;
    };
    cors: {
        origin: string | string[] | boolean;
        credentials: boolean;
        methods: string[];
        allowedHeaders: string[];
    };
}
export declare function getSecurityConfig(): SecurityConfig;
export declare function getCSPString(): string;
export declare function validateSecurityConfig(): {
    isValid: boolean;
    warnings: string[];
    errors: string[];
};
export declare function getSecurityHeaders(): Record<string, string>;
export declare function createSecurityMiddleware(): {
    helmet: {
        contentSecurityPolicy: {
            directives: HelmetCSPDirectives;
        };
        hsts: {
            maxAge: number;
            includeSubDomains: boolean;
            preload: boolean;
        };
        crossOriginEmbedderPolicy: boolean;
        crossOriginOpenerPolicy: {
            policy: string;
        };
        crossOriginResourcePolicy: {
            policy: string;
        };
        originAgentCluster: boolean;
        noSniff: boolean;
        frameguard: {
            action: string;
        };
        xssFilter: boolean;
        referrerPolicy: {
            policy: string;
        };
    };
    cors: {
        origin: string | string[] | boolean;
        credentials: boolean;
        methods: string[];
        allowedHeaders: string[];
    };
    rateLimit: {
        windowMs: number;
        max: number;
        skipSuccessfulRequests: boolean;
    };
};
export {};

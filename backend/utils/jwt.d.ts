export interface JwtPayload {
    id: string;
    email: string;
    role: string;
    iat?: number;
    exp?: number;
    iss?: string;
    aud?: string;
}
export declare const generateToken: (payload: JwtPayload) => string;
export declare const generateRefreshToken: (payload: JwtPayload) => string;
export declare const verifyToken: (token: string) => JwtPayload;
export declare const verifyRefreshToken: (token: string) => JwtPayload;
export declare const extractTokenFromHeader: (authHeader?: string) => string | null;
export declare const decodeToken: (token: string) => any;
export declare const isTokenExpired: (token: string) => boolean;
export declare const getTokenExpiration: (token: string) => Date | null;
export declare const validateJWTSecret: () => {
    isValid: boolean;
    warnings: string[];
    errors: string[];
};

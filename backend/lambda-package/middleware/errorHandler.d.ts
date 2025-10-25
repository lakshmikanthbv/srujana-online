import { NextFunction, Request, Response } from 'express';
export interface ApiError extends Error {
    statusCode?: number;
    code?: string;
}
export declare class AppError extends Error implements ApiError {
    statusCode: number;
    code: string;
    isOperational: boolean;
    constructor(message: string, statusCode: number, code?: string);
}
export declare const errorHandler: (error: ApiError, _req: Request, res: Response, _next: NextFunction) => void;
export declare const notFoundHandler: (req: Request, res: Response) => void;
export declare const asyncHandler: (fn: Function) => (req: Request, res: Response, next: NextFunction) => void;

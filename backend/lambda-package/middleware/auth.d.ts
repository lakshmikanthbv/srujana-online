import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../types';
export declare const authenticate: (req: import("express").Request, res: Response, next: NextFunction) => void;
export declare const authorize: (...roles: string[]) => (req: AuthenticatedRequest, _res: Response, next: NextFunction) => void;
export declare const requireAdmin: (req: AuthenticatedRequest, _res: Response, next: NextFunction) => void;
export declare const requireStudent: (req: AuthenticatedRequest, _res: Response, next: NextFunction) => void;
export declare const optionalAuth: (req: import("express").Request, res: Response, next: NextFunction) => void;

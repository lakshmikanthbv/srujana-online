import { Request, Response } from 'express';
export declare const getPerformanceAnalytics: (req: Request, res: Response, next: import("express").NextFunction) => void;
export declare const getErrorAnalytics: (req: Request, res: Response, next: import("express").NextFunction) => void;
export declare const getMonitoringAnalytics: (req: Request, res: Response, next: import("express").NextFunction) => void;
export declare const healthCheck: (req: Request, res: Response, next: import("express").NextFunction) => void;

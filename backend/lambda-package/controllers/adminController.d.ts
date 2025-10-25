import { Response } from 'express';
import { AuthenticatedRequest } from '../types';
export declare const getAdminStatistics: (_req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const uploadSong: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const getAdminSongs: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const updateSong: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const deleteSong: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const refreshCategoryStats: (_req: AuthenticatedRequest, res: Response) => Promise<void>;

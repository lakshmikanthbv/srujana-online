import { Response } from 'express';
import { AuthenticatedRequest } from '../types';
export declare const getPendingLyricsUploads: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const approveLyricsUpload: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const getSongLyricsUploads: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const replaceLyrics: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const batchProcessUploads: (req: AuthenticatedRequest, res: Response) => Promise<void>;

import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../types';
export declare const uploadLyrics: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const getMyUploads: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const getSongLyrics: (req: Request, res: Response) => Promise<void>;
export declare const deleteLyricsUpload: (req: AuthenticatedRequest, res: Response) => Promise<void>;

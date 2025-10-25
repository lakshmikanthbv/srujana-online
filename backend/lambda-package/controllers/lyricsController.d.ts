import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../types';
export declare const uploadLyricsToSong: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const getMySongs: (req: AuthenticatedRequest, res: Response) => Promise<void>;
export declare const getSongLyrics: (req: Request, res: Response) => Promise<void>;
export declare const removeLyricsFromSong: (req: AuthenticatedRequest, res: Response) => Promise<void>;

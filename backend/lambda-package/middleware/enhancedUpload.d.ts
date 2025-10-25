import { Request } from 'express';
import multer from 'multer';
declare const enhancedUpload: multer.Multer;
export declare const uploadEnhancedSong: any;
export declare const handleEnhancedUploadError: (error: any, _req: Request, res: any, _next: any) => any;
export default enhancedUpload;

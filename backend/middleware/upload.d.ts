import { Request } from 'express';
import multer from 'multer';
declare const upload: multer.Multer;
export declare const uploadSingle: any;
export declare const handleUploadError: (error: any, _req: Request, res: any, _next: any) => any;
export default upload;

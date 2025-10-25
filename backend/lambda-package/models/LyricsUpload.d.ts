import mongoose from 'mongoose';
export interface ILyricsUpload {
    _id: string;
    songTitle: string;
    language: 'english' | 'kannada';
    uploadedBy: string;
    fileName: string;
    s3Key: string;
    s3Url: string;
    fileSize: number;
    mimeType: string;
    status: 'pending' | 'approved' | 'rejected';
    reviewedBy?: string;
    reviewedAt?: Date;
    rejectionReason?: string;
    isReplacement: boolean;
    replacedLyricsId?: string;
    createdAt: Date;
    updatedAt: Date;
}
export type LyricsUploadDocument = mongoose.Document & ILyricsUpload;
export declare const LyricsUpload: mongoose.Model<LyricsUploadDocument, {}, {}, {}, mongoose.Document<unknown, {}, LyricsUploadDocument, {}, {}> & mongoose.Document<unknown, any, any, Record<string, any>, {}> & ILyricsUpload & Required<{
    _id: string;
}> & {
    __v: number;
}, any>;
export default LyricsUpload;

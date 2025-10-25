import mongoose from 'mongoose';
export interface ISong {
    _id: string;
    title: string;
    titleKannada?: string;
    category: 'Bhava Geete' | 'Janapada Geete' | 'Devara Naama' | 'Tatva Geete' | 'Desha Bhakti Geete' | 'Others';
    description?: string;
    tags: string[];
    songFileUrl?: string;
    youtubeUrl?: string;
    lyricsFileUrl?: string;
    thumbnailUrl?: string;
    lastUpdatedDate: Date;
    songFileMetadata?: {
        originalName: string;
        size: number;
        mimeType: string;
        duration?: number;
    };
    lyricsFileMetadata?: {
        originalName: string;
        size: number;
        mimeType: string;
        dimensions?: {
            width: number;
            height: number;
        };
    };
    thumbnailFileMetadata?: {
        originalName: string;
        size: number;
        mimeType: string;
        dimensions?: {
            width: number;
            height: number;
        };
    };
    youtubeMetadata?: {
        title: string;
        thumbnail: string;
        duration?: number;
        channelName: string;
    };
    lyrics?: string;
    lyricsImages?: {
        english?: string;
        kannada?: string;
    };
    status: 'draft' | 'published' | 'archived';
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}
export type SongDocument = mongoose.Document & ISong;
export declare const Song: mongoose.Model<SongDocument, {}, {}, {}, mongoose.Document<unknown, {}, SongDocument, {}, {}> & mongoose.Document<unknown, any, any, Record<string, any>, {}> & ISong & Required<{
    _id: string;
}> & {
    __v: number;
}, any>;
export default Song;

import Joi from 'joi';
export declare const registerSchema: Joi.ObjectSchema<any>;
export declare const loginSchema: Joi.ObjectSchema<any>;
export declare const createSongSchema: Joi.ObjectSchema<any>;
export declare const updateSongSchema: Joi.ObjectSchema<any>;
export declare const updateProfileSchema: Joi.ObjectSchema<any>;
export declare const createEnhancedSongSchema: Joi.ObjectSchema<any>;
export declare const songQuerySchema: Joi.ObjectSchema<any>;
export declare const validate: (schema: Joi.ObjectSchema) => (req: any, res: any, next: any) => any;
export declare const validateEnhancedSong: (req: any, res: any, next: any) => any;
export declare const validateFileUpload: (file: any, type: "song" | "lyrics" | "thumbnail") => {
    isValid: boolean;
    errors: string[];
};
export declare const validateYouTubeUrl: (url: string) => {
    isValid: boolean;
    error: string;
    videoId: null;
} | {
    isValid: boolean;
    error: null;
    videoId: string;
};
export declare const validateQuery: (schema: Joi.ObjectSchema) => (req: any, res: any, next: any) => any;

export interface CollectionConfig {
    baseCollectionName: string;
    useTestPrefix?: boolean;
}
export declare function getCollectionName(baseCollectionName: string): string;
export declare function getCollectionNames(): {
    users: string;
    songs: string;
    lyricsUploads: string;
};
export declare function isUsingTestCollections(): boolean;
export declare function getTestCollectionNames(): {
    users: string;
    songs: string;
    lyricsUploads: string;
};
export declare function getProductionCollectionNames(): {
    users: string;
    songs: string;
    lyricsUploads: string;
};
export declare function cleanupTestCollections(connection: any): Promise<void>;
export declare function listTestCollections(connection: any): Promise<string[]>;
export declare function validateCollectionNaming(): {
    isValid: boolean;
    environment: string;
    usingTestCollections: boolean;
    collectionNames: Record<string, string>;
    warnings: string[];
};

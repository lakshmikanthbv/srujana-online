declare class APIValidator {
    private client;
    private results;
    private credentials;
    constructor(baseURL?: string);
    private addResult;
    private testEndpoint;
    validateHealthCheck(): Promise<void>;
    validateAuthEndpoints(): Promise<void>;
    validateSongEndpoints(): Promise<void>;
    validateUserEndpoints(): Promise<void>;
    validateLyricsEndpoints(): Promise<void>;
    validateAdminEndpoints(): Promise<void>;
    validateErrorHandling(): Promise<void>;
    runAllTests(): Promise<void>;
    private printSummary;
}
export default APIValidator;

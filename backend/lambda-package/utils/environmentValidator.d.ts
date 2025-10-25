interface ValidationResult {
    isValid: boolean;
    errors: string[];
    warnings: string[];
}
export declare const validateEnvironment: () => ValidationResult;
export declare const validateDynamoDBConfig: () => ValidationResult;
export declare const validateS3Config: () => ValidationResult;
export declare const getValidationSummary: () => {
    overall: ValidationResult;
    environment: ValidationResult;
    dynamodb: ValidationResult;
    s3: ValidationResult;
};
export {};

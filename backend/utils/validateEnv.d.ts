#!/usr/bin/env ts-node
interface ValidationResult {
    isValid: boolean;
    errors: string[];
    warnings: string[];
    summary: string;
}
declare function validateEnvironment(): ValidationResult;
export { validateEnvironment, ValidationResult };

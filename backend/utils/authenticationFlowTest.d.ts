interface AuthFlowTestResult {
    name: string;
    passed: boolean;
    details: any;
    recommendation?: string;
}
export declare function testAuthenticationFlow(): Promise<AuthFlowTestResult[]>;
export declare function runAuthFlowTestsCLI(): Promise<void>;
export {};

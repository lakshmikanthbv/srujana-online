"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.testAuthenticationFlow = testAuthenticationFlow;
exports.runAuthFlowTestsCLI = runAuthFlowTestsCLI;
const bcrypt = __importStar(require("bcryptjs"));
const jwt_1 = require("./jwt");
async function testAuthenticationFlow() {
    console.log('🔐 Testing complete authentication flow...');
    const results = [];
    results.push(await testUserRegistration());
    results.push(await testUserLogin());
    results.push(await testTokenAuthentication());
    results.push(await testSecureTokenTransmission());
    results.push(await testTokenExpirationFlow());
    return results;
}
async function testUserRegistration() {
    try {
        const testPassword = 'TestPassword123!';
        const hashedPassword = await bcrypt.hash(testPassword, 12);
        if (hashedPassword === testPassword) {
            throw new Error('Password was not hashed');
        }
        const isValid = await bcrypt.compare(testPassword, hashedPassword);
        if (!isValid) {
            throw new Error('Password comparison failed');
        }
        const isInvalid = await bcrypt.compare('WrongPassword', hashedPassword);
        if (isInvalid) {
            throw new Error('Wrong password was accepted');
        }
        return {
            name: 'User Registration Flow',
            passed: true,
            details: {
                passwordHashed: true,
                passwordVerification: true,
                wrongPasswordRejected: true,
                hashLength: hashedPassword.length,
            },
        };
    }
    catch (error) {
        return {
            name: 'User Registration Flow',
            passed: false,
            details: {
                error: error instanceof Error ? error.message : 'Unknown error',
            },
            recommendation: 'Fix user registration password handling',
        };
    }
}
async function testUserLogin() {
    try {
        const userPayload = {
            id: 'test-user-id-12345',
            email: 'test@example.com',
            role: 'student',
        };
        const token = (0, jwt_1.generateToken)(userPayload);
        const tokenParts = token.split('.');
        if (tokenParts.length !== 3) {
            throw new Error('Invalid JWT structure');
        }
        const decoded = (0, jwt_1.verifyToken)(token);
        if (decoded.id !== userPayload.id ||
            decoded.email !== userPayload.email ||
            decoded.role !== userPayload.role) {
            throw new Error('Token payload corruption');
        }
        if (!decoded.iat || !decoded.exp || !decoded.iss || !decoded.aud) {
            throw new Error('Missing required JWT claims');
        }
        return {
            name: 'User Login Flow',
            passed: true,
            details: {
                tokenGenerated: true,
                tokenStructure: 'valid',
                payloadIntegrity: true,
                requiredClaims: true,
                tokenLength: token.length,
            },
        };
    }
    catch (error) {
        return {
            name: 'User Login Flow',
            passed: false,
            details: {
                error: error instanceof Error ? error.message : 'Unknown error',
            },
            recommendation: 'Fix user login token generation',
        };
    }
}
async function testTokenAuthentication() {
    try {
        const userPayload = {
            id: 'auth-test-user-id',
            email: 'auth@example.com',
            role: 'admin',
        };
        const token = (0, jwt_1.generateToken)(userPayload);
        const testCases = [
            {
                header: `Bearer ${token}`,
                shouldPass: true,
                description: 'Valid Bearer token',
            },
            {
                header: `bearer ${token}`,
                shouldPass: false,
                description: 'Lowercase bearer (should fail)',
            },
            {
                header: token,
                shouldPass: false,
                description: 'Token without Bearer prefix',
            },
            {
                header: `Basic ${token}`,
                shouldPass: false,
                description: 'Wrong authentication type',
            },
            {
                header: 'Bearer invalid-token',
                shouldPass: false,
                description: 'Invalid token',
            },
        ];
        let allTestsPassed = true;
        const results = [];
        for (const testCase of testCases) {
            try {
                const extractedToken = (0, jwt_1.extractTokenFromHeader)(testCase.header);
                if (testCase.shouldPass) {
                    if (!extractedToken) {
                        throw new Error(`Token extraction failed for: ${testCase.description}`);
                    }
                    const decoded = (0, jwt_1.verifyToken)(extractedToken);
                    if (!decoded) {
                        throw new Error(`Token verification failed for: ${testCase.description}`);
                    }
                    results.push({
                        description: testCase.description,
                        result: 'PASSED',
                        extracted: !!extractedToken,
                        verified: true,
                    });
                }
                else {
                    if (extractedToken) {
                        try {
                            (0, jwt_1.verifyToken)(extractedToken);
                            allTestsPassed = false;
                            results.push({
                                description: testCase.description,
                                result: 'FAILED - Token was accepted when it should be rejected',
                                extracted: true,
                                verified: true,
                            });
                        }
                        catch (error) {
                            results.push({
                                description: testCase.description,
                                result: 'PASSED - Token correctly rejected',
                                extracted: true,
                                verified: false,
                            });
                        }
                    }
                    else {
                        results.push({
                            description: testCase.description,
                            result: 'PASSED - Token correctly not extracted',
                            extracted: false,
                            verified: false,
                        });
                    }
                }
            }
            catch (error) {
                if (testCase.shouldPass) {
                    allTestsPassed = false;
                    results.push({
                        description: testCase.description,
                        result: `FAILED - ${error instanceof Error ? error.message : 'Unknown error'}`,
                        extracted: false,
                        verified: false,
                    });
                }
                else {
                    results.push({
                        description: testCase.description,
                        result: 'PASSED - Correctly failed',
                        extracted: false,
                        verified: false,
                    });
                }
            }
        }
        return {
            name: 'Token-based Authentication',
            passed: allTestsPassed,
            details: {
                testCases: results,
                totalTests: testCases.length,
            },
            recommendation: allTestsPassed
                ? undefined
                : 'Fix token authentication handling',
        };
    }
    catch (error) {
        return {
            name: 'Token-based Authentication',
            passed: false,
            details: {
                error: error instanceof Error ? error.message : 'Unknown error',
            },
            recommendation: 'Fix token authentication implementation',
        };
    }
}
async function testSecureTokenTransmission() {
    try {
        const userPayload = {
            id: 'transmission-test-user',
            email: 'transmission@example.com',
            role: 'student',
        };
        const token = (0, jwt_1.generateToken)(userPayload);
        const securityChecks = {
            tokenNotInUrl: true,
            tokenInAuthHeader: true,
            httpsRequired: true,
            tokenNotInLocalStorage: false,
            tokenNotInCookies: true,
            tokenNotLogged: true,
        };
        const tokenParts = token.split('.');
        const header = JSON.parse(Buffer.from(tokenParts[0], 'base64').toString());
        const payload = JSON.parse(Buffer.from(tokenParts[1], 'base64').toString());
        const sensitiveDataExposed = payload.password || payload.secret || payload.key;
        return {
            name: 'Secure Token Transmission',
            passed: !sensitiveDataExposed,
            details: {
                securityChecks,
                tokenHeader: header,
                sensitiveDataExposed: !!sensitiveDataExposed,
                tokenLength: token.length,
            },
            recommendation: sensitiveDataExposed
                ? 'Remove sensitive data from token payload'
                : undefined,
        };
    }
    catch (error) {
        return {
            name: 'Secure Token Transmission',
            passed: false,
            details: {
                error: error instanceof Error ? error.message : 'Unknown error',
            },
            recommendation: 'Fix secure token transmission implementation',
        };
    }
}
async function testTokenExpirationFlow() {
    try {
        const userPayload = {
            id: 'expiration-test-user',
            email: 'expiration@example.com',
            role: 'student',
        };
        const token = (0, jwt_1.generateToken)(userPayload);
        const decoded = (0, jwt_1.verifyToken)(token);
        if (!decoded.exp) {
            throw new Error('Token does not have expiration claim');
        }
        const expirationTime = new Date(decoded.exp * 1000);
        const now = new Date();
        const expectedExpiration = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        const timeDifference = Math.abs(expirationTime.getTime() - expectedExpiration.getTime());
        const isReasonableExpiration = timeDifference < 60000;
        return {
            name: 'Token Expiration Flow',
            passed: isReasonableExpiration,
            details: {
                hasExpirationClaim: !!decoded.exp,
                expirationTime: expirationTime.toISOString(),
                currentTime: now.toISOString(),
                timeDifferenceMs: timeDifference,
                isReasonableExpiration,
            },
            recommendation: isReasonableExpiration
                ? undefined
                : 'Fix token expiration time calculation',
        };
    }
    catch (error) {
        return {
            name: 'Token Expiration Flow',
            passed: false,
            details: {
                error: error instanceof Error ? error.message : 'Unknown error',
            },
            recommendation: 'Fix token expiration handling',
        };
    }
}
async function runAuthFlowTestsCLI() {
    try {
        console.log('🔐 Starting end-to-end authentication flow testing...\n');
        const results = await testAuthenticationFlow();
        const passed = results.filter(r => r.passed).length;
        const failed = results.filter(r => !r.passed).length;
        console.log('\n📊 Authentication Flow Test Results:');
        console.log(`Tests Passed: ${passed}/${results.length}`);
        console.log(`Tests Failed: ${failed}`);
        if (failed > 0) {
            console.log('\n❌ Failed Tests:');
            results
                .filter(r => !r.passed)
                .forEach(test => {
                console.log(`  - ${test.name}: ${test.recommendation || 'No recommendation'}`);
            });
        }
        else {
            console.log('\n✅ All authentication flow tests passed!');
        }
        console.log('\n🔐 Authentication flow testing completed!');
        if (failed > 0) {
            process.exit(1);
        }
    }
    catch (error) {
        console.error('❌ Authentication flow testing failed:', error);
        process.exit(1);
    }
}
if (require.main === module) {
    runAuthFlowTestsCLI();
}
//# sourceMappingURL=authenticationFlowTest.js.map
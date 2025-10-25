import { NextFunction, Request, Response } from 'express';
export declare const handleDynamoDBErrors: (error: Error, _req: Request, res: Response, next: NextFunction) => void;
export declare const handleDynamoDBOperation: <T extends any[], R>(operation: (...args: T) => Promise<R>) => (...args: T) => Promise<R>;
export declare const dynamoDBAsyncHandler: (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) => (req: Request, res: Response, next: NextFunction) => void;
export default handleDynamoDBErrors;

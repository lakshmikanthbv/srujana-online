import mongoose from 'mongoose';
export interface IUser {
    _id: string;
    name: string;
    email: string;
    password: string;
    role: 'student' | 'admin';
    favorites: string[];
    createdAt: Date;
    updatedAt: Date;
}
export interface IUserMethods {
    comparePassword(candidatePassword: string): Promise<boolean>;
}
export type UserDocument = mongoose.Document & IUser & IUserMethods;
export declare const User: mongoose.Model<UserDocument, {}, {}, {}, mongoose.Document<unknown, {}, UserDocument, {}, {}> & mongoose.Document<unknown, any, any, Record<string, any>, {}> & IUser & IUserMethods & Required<{
    _id: string;
}> & {
    __v: number;
}, any>;
export default User;

import { Response } from 'express';
import { StatusCodes } from 'http-status-codes';

export const sendSuccess = <T>(
    res: Response,
    data: T,
    message: string = 'Success',
    statusCode: number = StatusCodes.OK
): void => {
    res.status(statusCode).json({
        status: 'success',
        message,
        data,
    });
};

export const sendCreated = <T>(res: Response, data: T, message: string = 'Created'): void => {
    sendSuccess(res, data, message, StatusCodes.CREATED);
};

export const sendNoContent = (res: Response): void => {
    res.status(StatusCodes.NO_CONTENT).send();
};

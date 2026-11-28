import type { Response } from "express";

export interface SuccessResponse<Data> {
    success: true;
    message: string;
    data: Data;
}

export interface ErrorResponse {
    success: false;
    message: string;
    errorCode: string;
    data: null;
}

export interface Pagination {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
}

export interface PaginatedResponse<Item> extends SuccessResponse<Item[]> {
    pagination: Pagination;
}

export function sendSuccess<Data>(
    response: Response<SuccessResponse<Data>>,
    message: string,
    data: Data,
    statusCode: 200 | 201 = 200,
): void {
    response.status(statusCode).json({ success: true, message, data });
}

export function sendError(
    response: Response<ErrorResponse>,
    statusCode: number,
    errorCode: string,
    message: string,
): void {
    response.status(statusCode).json({ success: false, message, errorCode, data: null });
}

export function sendPaginated<Item>(
    response: Response<PaginatedResponse<Item>>,
    message: string,
    data: Item[],
    pagination: Pagination,
): void {
    response.status(200).json({ success: true, message, data, pagination });
}

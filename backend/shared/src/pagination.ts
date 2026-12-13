import type { Pagination } from "./response";

export function createPagination(page: number, limit: number, totalItems: number): Pagination {
    return {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit),
    };
}

import type { Response } from 'express';

export function ok<T>(res: Response, data: T, status = 200) {
  return res.status(status).json({ success: true, data });
}

export function created<T>(res: Response, data: T) {
  return ok(res, data, 201);
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function paginated<T>(items: T[], page: number, pageSize: number, total: number): Paginated<T> {
  return {
    items,
    page,
    pageSize,
    total,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  };
}

/** Converts 1-based page/pageSize into a PostgREST `.range()` tuple. */
export function range(page: number, pageSize: number): [number, number] {
  const from = (page - 1) * pageSize;
  return [from, from + pageSize - 1];
}

/**
 * PostgREST filter strings are a grammar, not data: `,` `(` `)` `.` and quotes
 * all carry meaning. Search text reaches those strings from the client, so it
 * is neutralised here - otherwise a crafted term could close one logical group
 * and open another, sidestepping an ownership filter.
 */
export function safeLike(term: string): string {
  return term
    .replace(/[(),.:;"'\*%!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

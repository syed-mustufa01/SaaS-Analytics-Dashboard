import type { PipelineStage } from 'mongoose';

export interface Page {
  page: number;
  pageSize: number;
}
export interface PageMeta extends Page {
  total: number;
  pages: number;
}

export const pageMeta = ({ page, pageSize }: Page, total: number): PageMeta => ({ page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) });
export const skipOf = ({ page, pageSize }: Page) => (page - 1) * pageSize;

/** Matches text literally: whatever people type can never become a pattern of its own. */
export const contains = (text: string) => ({ $regex: text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' });

/** "-soldAt" -> { soldAt: -1, _id: -1 }. The id settles ties, so pages never repeat or skip a row. */
export function sortOf(sort: string, map: Record<string, string> = {}): Record<string, 1 | -1> {
  const direction = sort.startsWith('-') ? -1 : 1;
  const key = sort.replace(/^-/, '');
  return { [map[key] ?? key]: direction, _id: direction };
}

export const paginate = (page: Page): PipelineStage.FacetPipelineStage[] => [{ $skip: skipOf(page) }, { $limit: page.pageSize }];

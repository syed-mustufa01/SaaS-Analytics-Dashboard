import { z } from 'zod';
import * as analytics from '../services/analytics.service.js';
import * as reports from '../services/report.service.js';
import { csvFile, download, endpoint } from '../utils/endpoint.js';
import { reportToPdf } from '../utils/pdf.js';
import { country, rangeFields, rangeQuery, text } from '../validators/common.js';

const reportQuery = z.object({
  type: z.enum(reports.REPORT_TYPES),
  ...rangeFields,
  month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'Choose a month.').optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  country: country.optional(),
  category: text(60).optional(),
});

export const analyticsEndpoints = [
  endpoint({ method: 'get', path: '/analytics/overview', tag: 'Analytics', summary: 'Key figures and charts of the dashboard', access: { permission: 'analytics:read', feature: 'basic_analytics' }, query: rangeQuery, handler: (ctx) => analytics.overview(ctx, ctx.query) }),
  endpoint({ method: 'get', path: '/analytics/sales', tag: 'Analytics', summary: 'Sales by day, product, category, country and customer', access: { permission: 'sales:read', feature: 'basic_analytics' }, query: z.object({ ...rangeFields, country: country.optional(), category: text(60).optional() }), handler: (ctx) => analytics.salesAnalytics(ctx, ctx.query) }),
  endpoint({ method: 'get', path: '/analytics/revenue', tag: 'Analytics', summary: 'Revenue, MRR movement, plans, refunds and forecast', access: { permission: 'revenue:read', feature: 'advanced_analytics' }, query: rangeQuery, handler: (ctx) => analytics.revenueAnalytics(ctx, ctx.query) }),
  endpoint({ method: 'get', path: '/analytics/customers', tag: 'Analytics', summary: 'Acquisition, churn, retention and cohorts', access: { permission: 'customers:read', feature: 'basic_analytics' }, query: rangeQuery, handler: (ctx) => analytics.customerAnalytics(ctx, ctx.query) }),

  endpoint({ method: 'get', path: '/reports/types', tag: 'Reports', summary: 'Reports your role may open, and whether the plan includes them', access: { permission: 'reports:read' }, handler: async (ctx) => reports.availableReports(ctx) }),
  endpoint({ method: 'get', path: '/reports/preview', tag: 'Reports', summary: 'A report as data', access: { permission: 'reports:read' }, query: reportQuery, handler: (ctx) => reports.buildReport(ctx, ctx.query) }),
  endpoint({
    method: 'get',
    path: '/reports/pdf',
    tag: 'Reports',
    summary: 'A report as PDF',
    access: { permission: 'reports:read', feature: 'pdf_export' },
    limiter: 'export',
    produces: 'application/pdf',
    query: reportQuery,
    handler: async (ctx) => {
      const { report, name } = await reports.exportReport(ctx, ctx.query, 'pdf');
      return download(`${name}.pdf`, 'application/pdf', await reportToPdf(report));
    },
  }),
  endpoint({
    method: 'get',
    path: '/reports/csv',
    tag: 'Reports',
    summary: 'A report as CSV',
    access: { permission: 'reports:read', feature: 'csv_export' },
    limiter: 'export',
    produces: 'text/csv',
    query: reportQuery,
    handler: async (ctx) => {
      const { report, name } = await reports.exportReport(ctx, ctx.query, 'csv');
      return csvFile(name, reports.reportToCsv(report));
    },
  }),
];

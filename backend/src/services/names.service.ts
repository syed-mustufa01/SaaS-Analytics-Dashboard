import { CustomerModel, ProductModel } from '../models/index.js';
import { oid, type Id } from '../utils/ids.js';

/** Looks names up after the numbers are grouped and limited, so only the rows on screen are read. */
export async function customerNames(orgId: Id, ids: (string | Id)[]) {
  const rows = await CustomerModel.find({ orgId, _id: { $in: [...new Set(ids.map(String))].filter(Boolean).map(oid) } }, { name: 1, company: 1, email: 1 }).lean();
  return new Map(rows.map((r) => [String(r._id), { name: r.name, company: r.company, email: r.email }]));
}
export async function productNames(orgId: Id) {
  const rows = await ProductModel.find({ orgId }, { name: 1, category: 1 }).lean();
  return new Map(rows.map((r) => [String(r._id), r.name]));
}

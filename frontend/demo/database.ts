/**
 * Stands in for Mongoose in the browser demo, so that the services of the API run
 * unchanged inside one page. Documents live in arrays, and mingo answers the same
 * queries and pipelines as MongoDB. Nothing here is part of the real application.
 */
import { Aggregator } from 'mingo/aggregator';
import { Context } from 'mingo/core';
import * as accumulator from 'mingo/operators/accumulator';
import * as expression from 'mingo/operators/expression';
import * as pipeline from 'mingo/operators/pipeline';
import * as projection from 'mingo/operators/projection';
import * as query from 'mingo/operators/query';
import { Query } from 'mingo/query';
import { update } from 'mingo/updater';

type Doc = Record<string, unknown> & { _id: string };
type Filter = Record<string, unknown>;
type Options = Record<string, unknown> | undefined;

export const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');

/* mingo builds a formatter for every document, which takes seconds for a year of orders. Within one hour the offset of a zone never changes. */
const formatters = new Map<string, Intl.DateTimeFormat>();
const days = new Map<string, string>();
function dayIn(zone: string, at: Date) {
  const key = `${zone}${Math.floor(at.getTime() / 900_000)}`;
  let day = days.get(key);
  if (!day) {
    let formatter = formatters.get(zone);
    if (!formatter) formatters.set(zone, (formatter = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })));
    days.set(key, (day = formatter.format(at)));
  }
  return day;
}
const read = (doc: Record<string, unknown>, path: string) => path.split('.').reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], doc);
const $dateToString = (doc: Record<string, unknown>, args: { date: string; format: string; timezone: string }) => {
  const at = read(doc, args.date.slice(1));
  if (!(at instanceof Date)) return null;
  const day = dayIn(args.timezone, at);
  return args.format === '%Y-%m' ? day.slice(0, 7) : day;
};
const context = Context.init({ accumulator, expression: { ...expression, $dateToString }, pipeline, projection, query } as never);
const base = { idKey: '_id', context } as const;

/* ------------------------------ Schemas ------------------------------ */
interface Leaf {
  type?: unknown;
  default?: unknown;
  trim?: boolean;
  lowercase?: boolean;
}
interface Index {
  keys: string[];
  matches: ((doc: Doc) => boolean) | null;
}
export class Schema {
  static Types = { ObjectId: String, Mixed: Object };
  readonly unique: Index[] = [];
  constructor(
    readonly fields: Record<string, unknown>,
    readonly options: { timestamps?: boolean | { createdAt?: boolean; updatedAt?: boolean }; _id?: boolean } = {},
  ) {}
  index(keys: Record<string, number>, options: { unique?: boolean; partialFilterExpression?: Filter } = {}) {
    if (!options.unique) return;
    const partial = options.partialFilterExpression && new Query(options.partialFilterExpression, base as never);
    this.unique.push({ keys: Object.keys(keys), matches: partial ? (doc) => partial.test(doc) : null });
  }
}
const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype;
const isLeaf = (v: unknown): v is Leaf => typeof v === 'function' || Array.isArray(v) || (isPlain(v) && 'type' in v && !(isPlain(v.type) && 'type' in v.type));

/** Fills in defaults and drops fields the schema does not know, as Mongoose does when it creates a document. */
function shape(fields: Record<string, unknown>, input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(fields)) {
    const value = input[key];
    if (field instanceof Schema) out[key] = value === undefined ? undefined : shape(field.fields, value as Doc);
    else if (!isLeaf(field)) out[key] = shape(field as Record<string, unknown>, (value ?? {}) as Doc);
    else {
      const leaf: Leaf = Array.isArray(field) || typeof field === 'function' ? { type: field } : field;
      const item: unknown = Array.isArray(leaf.type) ? leaf.type[0] : null;
      if (value === undefined) out[key] = typeof leaf.default === 'function' ? (leaf.default as () => unknown)() : leaf.default !== undefined ? structuredClone(leaf.default) : item ? [] : undefined;
      else if (item && (item instanceof Schema || (isPlain(item) && !isLeaf(item)))) {
        const withId = !(item instanceof Schema) || item.options._id !== false;
        out[key] = (value as Doc[]).map((v) => ({ ...(withId ? { _id: v._id ?? newId() } : {}), ...shape(item instanceof Schema ? item.fields : item, v) }));
      } else if (typeof value === 'string') out[key] = leaf.lowercase ? value.trim().toLowerCase() : leaf.trim ? value.trim() : value;
      else out[key] = structuredClone(value);
    }
    if (out[key] === undefined) delete out[key];
  }
  return out;
}

const withoutInsertOnly = (changes: Record<string, unknown>) => Object.fromEntries(Object.entries(changes).filter(([k]) => k !== '$setOnInsert'));

/* ------------------------------ Models ------------------------------ */
const collections = new Map<string, Doc[]>();
export const stats = () => {
  let documents = 0;
  for (const rows of collections.values()) documents += rows.length;
  return { collections: collections.size, documents, sizeBytes: documents * 420 };
};

/** Puts everything back when the work fails, as a transaction does. Documents are replaced and never changed in place. */
export async function transaction<T>(work: (session: undefined) => Promise<T>): Promise<T> {
  const before = [...collections].map(([name, rows]) => [name, [...rows]] as const);
  try {
    return await work(undefined);
  } catch (error) {
    for (const [name, rows] of before) collections.get(name)!.splice(0, Infinity, ...rows);
    throw error;
  }
}

/** A query that runs when it is awaited. */
class Pending<T> implements PromiseLike<T> {
  private order?: Record<string, number>;
  private from = 0;
  private most = Infinity;
  constructor(private readonly run: (order: Record<string, number> | undefined, from: number, most: number) => T) {}
  sort(order: Record<string, number>) {
    this.order = order;
    return this;
  }
  skip(n: number) {
    this.from = n;
    return this;
  }
  limit(n: number) {
    this.most = n;
    return this;
  }
  lean() {
    return this;
  }
  session() {
    return this;
  }
  then<A = T, B = never>(done?: ((value: T) => A | PromiseLike<A>) | null, failed?: ((reason: unknown) => B | PromiseLike<B>) | null) {
    return new Promise<T>((resolve) => resolve(this.run(this.order, this.from, this.most))).then(done, failed);
  }
  catch<B>(failed: (reason: unknown) => B) {
    return this.then(null, failed);
  }
}

export function model(name: string, schema: Schema) {
  const collection = `${name.toLowerCase()}s`;
  const rows: Doc[] = [];
  collections.set(collection, rows);

  const find = (filter: Filter = {}, limit = Infinity) => {
    const q = new Query(filter, base as never);
    // Most lookups are by id, so they skip everything else.
    const found: Doc[] = [];
    for (const row of rows) {
      if (typeof filter._id === 'string' && row._id !== filter._id) continue;
      if (q.test(row)) found.push(row);
      if (found.length >= limit) break;
    }
    return found;
  };
  const select = (filter: Filter = {}, fields?: Record<string, number>) =>
    new Pending<Doc[]>((order, from, most) => {
      let cursor = new Query(filter, base as never).find<Doc>(rows, fields as never);
      if (order) cursor = cursor.sort(order as never);
      if (from) cursor = cursor.skip(from);
      if (most !== Infinity) cursor = cursor.limit(most);
      return structuredClone(cursor.all()) as Doc[];
    });
  const first = (filter: Filter = {}, fields?: Record<string, number>) =>
    new Pending<Doc | null>((order) => {
      const found = order ? new Query(filter, base as never).find<Doc>(rows).sort(order as never).limit(1).all()[0] : find(filter, 1)[0];
      if (!found) return null;
      return structuredClone(fields ? (new Query({}, base as never).find<Doc>([found], fields as never).all()[0] as Doc) : found) as Doc;
    });

  const keyOf = (index: Index, doc: Doc) => (index.matches && !index.matches(doc) ? null : JSON.stringify(index.keys.map((k) => read(doc, k) ?? null)));
  function checkUnique(added: Doc[], replaced?: Doc) {
    for (const index of schema.unique) {
      const wanted = new Set<string>();
      for (const doc of added) {
        const key = keyOf(index, doc);
        if (key === null || (replaced && keyOf(index, replaced) === key)) continue;
        if (wanted.has(key)) throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
        wanted.add(key);
      }
      if (wanted.size && rows.some((row) => row !== replaced && wanted.has(keyOf(index, row) ?? ''))) throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    }
    const ids = new Set(added.map((d) => d._id));
    if (!replaced && rows.some((r) => ids.has(r._id))) throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
  }
  const build = (input: Record<string, unknown>) => {
    const now = new Date();
    const stamps = schema.options.timestamps;
    const times: Record<string, unknown> = {};
    if (stamps) {
      if (stamps === true || stamps.createdAt !== false) times.createdAt = input.createdAt ?? now;
      if (stamps === true || stamps.updatedAt !== false) times.updatedAt = input.updatedAt ?? now;
    }
    return { _id: input._id ?? newId(), ...shape(schema.fields, input), ...times } as Doc;
  };
  const insert = async (input: Record<string, unknown>[]) => {
    const docs = input.map(build);
    checkUnique(docs);
    rows.push(...docs);
    return structuredClone(docs) as Doc[];
  };

  function change(before: Doc, changes: Record<string, unknown>) {
    const after = structuredClone(before) as Doc;
    const rest = withoutInsertOnly(changes);
    const steps = Object.keys(rest).some((k) => k.startsWith('$')) ? rest : { $set: rest };
    // New entries of a list get an id, as with Mongoose.
    const push = steps.$push as Record<string, unknown> | undefined;
    if (push) for (const [field, value] of Object.entries(push)) if (isPlain(value) && !value._id && !('$each' in value)) push[field] = { _id: newId(), ...value };
    update(after, steps as never, [], undefined, { cloneMode: 'deep', queryOptions: base as never });
    if (schema.options.timestamps && 'updatedAt' in before) after.updatedAt = new Date();
    checkUnique([after], before);
    rows[rows.indexOf(before)] = after;
    return after;
  }
  function upsert(filter: Filter, changes: Record<string, unknown>) {
    const equal = Object.fromEntries(Object.entries(filter).filter(([k, v]) => !k.startsWith('$') && !(isPlain(v) && Object.keys(v).some((o) => o.startsWith('$')))));
    const doc = build({ ...equal, ...(changes.$setOnInsert as object | undefined) });
    const rest = withoutInsertOnly(changes);
    if (Object.keys(rest).length) update(doc, rest as never, [], undefined, { cloneMode: 'deep', queryOptions: base as never });
    checkUnique([doc]);
    rows.push(doc);
    return doc;
  }
  const write = async (filter: Filter, changes: Record<string, unknown>, options: Options, many: boolean) => {
    const found = find(filter, many ? Infinity : 1);
    if (!found.length && options?.upsert) {
      const doc = upsert(filter, changes);
      return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: doc._id };
    }
    found.forEach((doc) => change(doc, changes));
    return { matchedCount: found.length, modifiedCount: found.length, upsertedCount: 0, upsertedId: null };
  };
  const remove = async (filter: Filter, limit = Infinity) => {
    const gone = new Set(find(filter, limit));
    if (gone.size) rows.splice(0, Infinity, ...rows.filter((r) => !gone.has(r)));
    return { deletedCount: gone.size };
  };

  return {
    modelName: name,
    find: select,
    findOne: first,
    findById: (id: string, fields?: Record<string, number>) => first({ _id: id }, fields),
    create: async (input: Record<string, unknown> | Record<string, unknown>[]) => (Array.isArray(input) ? insert(input) : (await insert([input]))[0]),
    insertMany: insert,
    updateOne: (filter: Filter, changes: Record<string, unknown>, options?: Options) => write(filter, changes, options, false),
    updateMany: (filter: Filter, changes: Record<string, unknown>, options?: Options) => write(filter, changes, options, true),
    findOneAndUpdate: (filter: Filter, changes: Record<string, unknown>, options?: Options) =>
      new Pending<Doc | null>(() => {
        const before = find(filter, 1)[0];
        if (!before) return options?.upsert ? (structuredClone(upsert(filter, changes)) as Doc) : null;
        const after = change(before, changes);
        return structuredClone(options?.returnDocument === 'after' ? after : before) as Doc;
      }),
    findOneAndDelete: (filter: Filter) =>
      new Pending<Doc | null>(() => {
        const found = find(filter, 1)[0] ?? null;
        if (found) rows.splice(rows.indexOf(found), 1);
        return found;
      }),
    deleteOne: (filter: Filter) => remove(filter, 1),
    deleteMany: (filter: Filter) => remove(filter),
    countDocuments: (filter: Filter = {}) => new Pending(() => find(filter).length),
    exists: (filter: Filter) =>
      new Pending(() => {
        const found = find(filter, 1)[0];
        return found ? { _id: found._id } : null;
      }),
    distinct: async (field: string, filter: Filter = {}) => [...new Set(find(filter).map((d) => read(d, field)))],
    aggregate: async (stages: Record<string, unknown>[]) => {
      // A first $match runs here, because it is most of the work and needs no copies.
      const [head, ...tail] = stages;
      const matched = head && '$match' in head ? find(head.$match as Filter) : rows;
      const rest = head && '$match' in head ? tail : stages;
      return structuredClone(new Aggregator(rest as never, { ...base, collectionResolver: (n: string) => collections.get(n) ?? [] } as never).run(matched as never));
    },
    createIndexes: async () => undefined,
  };
}

export type PipelineStage = Record<string, unknown>;
export type ClientSession = undefined;
export default { model, Schema };

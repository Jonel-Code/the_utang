// biome-ignore-all lint/complexity/noThisInStatic: Active Record static methods rely on polymorphic `this` for subclass inference
import {
	and,
	asc,
	desc,
	count as drizzleCount,
	eq,
	gt,
	gte,
	ilike,
	inArray,
	isNotNull,
	isNull,
	like,
	lt,
	lte,
	ne,
	notInArray,
	or,
	type SQL,
} from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { getDb } from "../db.ts";

export type WhereOperator =
	| "="
	| "!="
	| "<>"
	| ">"
	| ">="
	| "<"
	| "<="
	| "like"
	| "ilike";

export type OrderDirection = "asc" | "desc";

export interface PaginatedResult<TModel> {
	data: TModel[];
	total: number;
	perPage: number;
	currentPage: number;
	lastPage: number;
	hasMore: boolean;
}

export class ModelNotFoundError extends Error {
	constructor(modelName: string, detail?: string) {
		super(
			detail
				? `${modelName} not found (${detail}).`
				: `${modelName} not found.`,
		);
		this.name = "ModelNotFoundError";
	}
}

export type ColumnKey<TTable extends PgTable> = keyof TTable["$inferSelect"] &
	string;

export type TableSelect<TTable extends PgTable> = TTable["$inferSelect"];
export type TableInsert<TTable extends PgTable> = TTable["$inferInsert"];

export interface ModelConstructor<
	TTable extends PgTable,
	TModel extends Model<TTable>,
> {
	new (attributes: TableSelect<TTable>): TModel;
	readonly table: TTable;
	readonly primaryKey: string;
	readonly timestamps: boolean;
}

function getColumn<TTable extends PgTable>(
	table: TTable,
	key: ColumnKey<TTable>,
): PgColumn {
	const column = (table as unknown as Record<string, PgColumn | undefined>)[
		key
	];
	if (!column) {
		throw new Error(`Column "${key}" does not exist on table.`);
	}
	return column;
}

function buildComparison(
	column: PgColumn,
	operator: WhereOperator,
	value: unknown,
): SQL {
	switch (operator) {
		case "=":
			return value === null ? isNull(column) : eq(column, value);
		case "!=":
		case "<>":
			return value === null ? isNotNull(column) : ne(column, value);
		case ">":
			return gt(column, value);
		case ">=":
			return gte(column, value);
		case "<":
			return lt(column, value);
		case "<=":
			return lte(column, value);
		case "like":
			return like(column, String(value));
		case "ilike":
			return ilike(column, String(value));
	}
}

export class QueryBuilder<
	TTable extends PgTable,
	TModel extends Model<TTable>,
> {
	private readonly modelClass: ModelConstructor<TTable, TModel>;
	private readonly conditions: Array<{ boolean: "and" | "or"; sql: SQL }> = [];
	private readonly orderings: SQL[] = [];
	private limitValue?: number;
	private offsetValue?: number;

	constructor(modelClass: ModelConstructor<TTable, TModel>) {
		this.modelClass = modelClass;
	}

	private get table(): TTable {
		return this.modelClass.table;
	}

	where<K extends ColumnKey<TTable>>(
		column: K,
		value: TableSelect<TTable>[K],
	): this;
	where<K extends ColumnKey<TTable>>(
		column: K,
		operator: WhereOperator,
		value: TableSelect<TTable>[K] | string,
	): this;
	where(conditions: Partial<TableSelect<TTable>>): this;
	where(
		columnOrMap: ColumnKey<TTable> | Partial<TableSelect<TTable>>,
		...rest: [] | [unknown] | [WhereOperator, unknown]
	): this {
		if (typeof columnOrMap === "object" && columnOrMap !== null) {
			for (const [key, val] of Object.entries(columnOrMap)) {
				if (val !== undefined) {
					this.conditions.push({
						boolean: "and",
						sql: buildComparison(
							getColumn(this.table, key as ColumnKey<TTable>),
							"=",
							val,
						),
					});
				}
			}
			return this;
		}

		const column = getColumn(this.table, columnOrMap);
		if (rest.length === 1) {
			this.conditions.push({
				boolean: "and",
				sql: buildComparison(column, "=", rest[0]),
			});
		} else {
			this.conditions.push({
				boolean: "and",
				sql: buildComparison(column, rest[0] as WhereOperator, rest[1]),
			});
		}
		return this;
	}

	/**
	 * Append an OR condition left-to-right: `((A AND B) OR C)`.
	 * When mixing AND with grouped OR predicates, prefer `whereAnyColumn()` or `whereAnyRaw()`
	 * so parentheses are explicit.
	 */
	orWhere<K extends ColumnKey<TTable>>(
		column: K,
		value: TableSelect<TTable>[K],
	): this;
	orWhere<K extends ColumnKey<TTable>>(
		column: K,
		operator: WhereOperator,
		value: TableSelect<TTable>[K] | string,
	): this;
	orWhere(
		columnKey: ColumnKey<TTable>,
		...rest: [unknown] | [WhereOperator, unknown]
	): this {
		const column = getColumn(this.table, columnKey);
		const sql =
			rest.length === 1
				? buildComparison(column, "=", rest[0])
				: buildComparison(column, rest[0] as WhereOperator, rest[1]);
		this.conditions.push({ boolean: "or", sql });
		return this;
	}

	whereIn<K extends ColumnKey<TTable>>(
		columnKey: K,
		values: readonly TableSelect<TTable>[K][],
	): this {
		const column = getColumn(this.table, columnKey);
		this.conditions.push({
			boolean: "and",
			sql: inArray(column, values as unknown[]),
		});
		return this;
	}

	whereNotIn<K extends ColumnKey<TTable>>(
		columnKey: K,
		values: readonly TableSelect<TTable>[K][],
	): this {
		const column = getColumn(this.table, columnKey);
		this.conditions.push({
			boolean: "and",
			sql: notInArray(column, values as unknown[]),
		});
		return this;
	}

	whereNull<K extends ColumnKey<TTable>>(columnKey: K): this {
		this.conditions.push({
			boolean: "and",
			sql: isNull(getColumn(this.table, columnKey)),
		});
		return this;
	}

	whereNotNull<K extends ColumnKey<TTable>>(columnKey: K): this {
		this.conditions.push({
			boolean: "and",
			sql: isNotNull(getColumn(this.table, columnKey)),
		});
		return this;
	}

	whereRaw(sqlCondition: SQL): this {
		this.conditions.push({ boolean: "and", sql: sqlCondition });
		return this;
	}

	/**
	 * Match rows where ANY of the given columns equals `value`, grouped in parentheses
	 * so subsequent `.where(...)` clauses AND cleanly with it.
	 */
	whereAnyColumn<K extends ColumnKey<TTable>>(
		columnKeys: readonly K[],
		value: TableSelect<TTable>[K],
	): this {
		const checks = columnKeys.map((key) =>
			eq(getColumn(this.table, key), value),
		);
		return this.whereAnyRaw(...checks);
	}

	/**
	 * Add a parenthesized OR group of raw Drizzle SQL predicates, AND-ed with prior clauses.
	 */
	whereAnyRaw(...conditions: Array<SQL | undefined>): this {
		const valid = conditions.filter((c): c is SQL => c !== undefined);
		if (valid.length === 0) return this;
		const grouped = valid.length === 1 ? valid[0] : or(...valid);
		if (grouped) {
			this.conditions.push({ boolean: "and", sql: grouped });
		}
		return this;
	}

	orderBy<K extends ColumnKey<TTable>>(
		columnKey: K,
		direction: OrderDirection = "asc",
	): this {
		const column = getColumn(this.table, columnKey);
		this.orderings.push(direction === "desc" ? desc(column) : asc(column));
		return this;
	}

	latest(
		columnKey: ColumnKey<TTable> = "createdAt" as ColumnKey<TTable>,
	): this {
		return this.orderBy(columnKey, "desc");
	}

	oldest(
		columnKey: ColumnKey<TTable> = "createdAt" as ColumnKey<TTable>,
	): this {
		return this.orderBy(columnKey, "asc");
	}

	limit(value: number): this {
		this.limitValue = value;
		return this;
	}

	take(value: number): this {
		return this.limit(value);
	}

	offset(value: number): this {
		this.offsetValue = value;
		return this;
	}

	skip(value: number): this {
		return this.offset(value);
	}

	buildWhereClause(): SQL | undefined {
		if (this.conditions.length === 0) return undefined;

		let combined: SQL = this.conditions[0].sql;
		for (let i = 1; i < this.conditions.length; i++) {
			const next = this.conditions[i];
			const merged =
				next.boolean === "or"
					? or(combined, next.sql)
					: and(combined, next.sql);
			if (merged) {
				combined = merged;
			}
		}
		return combined;
	}

	async get(): Promise<TModel[]> {
		const db = getDb();
		const whereClause = this.buildWhereClause();

		let query = db
			.select()
			.from(this.table as PgTable)
			.$dynamic();
		if (whereClause) {
			query = query.where(whereClause);
		}
		if (this.orderings.length > 0) {
			query = query.orderBy(...this.orderings);
		}
		if (this.limitValue !== undefined) {
			query = query.limit(this.limitValue);
		}
		if (this.offsetValue !== undefined) {
			query = query.offset(this.offsetValue);
		}

		const rows = (await query) as TableSelect<TTable>[];
		return rows.map((row) => new this.modelClass(row));
	}

	async first(): Promise<TModel | null> {
		const previousLimit = this.limitValue;
		this.limitValue = 1;
		try {
			const rows = await this.get();
			return rows[0] ?? null;
		} finally {
			this.limitValue = previousLimit;
		}
	}

	async firstOrFail(): Promise<TModel> {
		const record = await this.first();
		if (!record) {
			throw new ModelNotFoundError(this.modelClass.name);
		}
		return record;
	}

	async count(): Promise<number> {
		const db = getDb();
		const whereClause = this.buildWhereClause();

		let query = db
			.select({ total: drizzleCount() })
			.from(this.table as PgTable)
			.$dynamic();
		if (whereClause) {
			query = query.where(whereClause);
		}

		const [row] = await query;
		return Number(row?.total ?? 0);
	}

	async exists(): Promise<boolean> {
		return (await this.count()) > 0;
	}

	async paginate(page = 1, perPage = 15): Promise<PaginatedResult<TModel>> {
		const safePage = Math.max(1, Math.floor(page));
		const safePerPage = Math.max(1, Math.floor(perPage));

		const total = await this.count();
		const lastPage = Math.max(1, Math.ceil(total / safePerPage));
		const data = await this.limit(safePerPage)
			.offset((safePage - 1) * safePerPage)
			.get();

		return {
			data,
			total,
			perPage: safePerPage,
			currentPage: safePage,
			lastPage,
			hasMore: safePage < lastPage,
		};
	}

	async update(values: Partial<TableInsert<TTable>>): Promise<TModel[]> {
		const db = getDb();
		const whereClause = this.buildWhereClause();

		const payload = this.modelClass.timestamps
			? ({ ...values, updatedAt: new Date() } as Partial<TableInsert<TTable>>)
			: values;

		let query = db
			.update(this.table as PgTable)
			.set(payload as Record<string, unknown>)
			.$dynamic();
		if (whereClause) {
			query = query.where(whereClause);
		}

		const rows = (await query.returning()) as TableSelect<TTable>[];
		return rows.map((row) => new this.modelClass(row));
	}

	async delete(): Promise<number> {
		const db = getDb();
		const whereClause = this.buildWhereClause();

		let query = db.delete(this.table as PgTable).$dynamic();
		if (whereClause) {
			query = query.where(whereClause);
		}

		const rows = await query.returning();
		return rows.length;
	}
}

/**
 * Base ActiveRecord model over Drizzle ORM.
 *
 * Subclass rules:
 * 1. Set `static override readonly table = <drizzleTable>`.
 * 2. Declare column properties with `declare` (NOT plain class fields) — with
 *    `useDefineForClassFields`, plain fields run after `super()` and overwrite hydrated values
 *    with `undefined`.
 * 3. `toJSON()` returns every column in the row (including sensitive fields like `passwordHash`).
 *    Always project models through service DTO helpers (e.g. `toAuthUser`, `toUserSummary`)
 *    before returning them from server functions.
 */
export abstract class Model<TTable extends PgTable> {
	static readonly table: PgTable;
	static readonly primaryKey: string = "id";
	static readonly timestamps: boolean = true;

	protected _attributes: TableSelect<TTable>;

	constructor(attributes: TableSelect<TTable>) {
		this._attributes = { ...attributes };
		Object.assign(this, attributes);
	}

	static query<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
	): QueryBuilder<TTable, TModel> {
		return new QueryBuilder<TTable, TModel>(this);
	}

	static all<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
	): Promise<TModel[]> {
		return new QueryBuilder<TTable, TModel>(this).get();
	}

	static find<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
		id: TableSelect<TTable>[ColumnKey<TTable>],
	): Promise<TModel | null> {
		return new QueryBuilder<TTable, TModel>(this)
			.where(this.primaryKey as ColumnKey<TTable>, id)
			.first();
	}

	static async findOrFail<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
		id: TableSelect<TTable>[ColumnKey<TTable>],
	): Promise<TModel> {
		const record = await new QueryBuilder<TTable, TModel>(this)
			.where(this.primaryKey as ColumnKey<TTable>, id)
			.first();
		if (!record) {
			throw new ModelNotFoundError(
				this.name,
				`${this.primaryKey}=${String(id)}`,
			);
		}
		return record;
	}

	static async create<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
		values: TableInsert<TTable>,
	): Promise<TModel> {
		const db = getDb();
		const [row] = (await db
			.insert(this.table as PgTable)
			.values(values as Record<string, unknown>)
			.returning()) as TableSelect<TTable>[];
		return new this(row);
	}

	static async createMany<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
		records: TableInsert<TTable>[],
	): Promise<TModel[]> {
		if (records.length === 0) return [];
		const db = getDb();
		const rows = (await db
			.insert(this.table as PgTable)
			.values(records as Record<string, unknown>[])
			.returning()) as TableSelect<TTable>[];
		return rows.map((row) => new this(row));
	}

	static async firstOrCreate<
		TTable extends PgTable,
		TModel extends Model<TTable>,
	>(
		this: ModelConstructor<TTable, TModel>,
		attributes: Partial<TableSelect<TTable>>,
		values: Partial<TableInsert<TTable>> = {},
	): Promise<TModel> {
		const existing = await new QueryBuilder<TTable, TModel>(this)
			.where(attributes)
			.first();
		if (existing) return existing;

		const db = getDb();
		const [row] = (await db
			.insert(this.table as PgTable)
			.values({ ...attributes, ...values } as Record<string, unknown>)
			.returning()) as TableSelect<TTable>[];
		return new this(row);
	}

	static async updateOrCreate<
		TTable extends PgTable,
		TModel extends Model<TTable>,
	>(
		this: ModelConstructor<TTable, TModel>,
		attributes: Partial<TableSelect<TTable>>,
		values: Partial<TableInsert<TTable>>,
	): Promise<TModel> {
		const existing = await new QueryBuilder<TTable, TModel>(this)
			.where(attributes)
			.first();
		if (existing) {
			return existing.update(values) as Promise<TModel>;
		}

		const db = getDb();
		const [row] = (await db
			.insert(this.table as PgTable)
			.values({ ...attributes, ...values } as Record<string, unknown>)
			.returning()) as TableSelect<TTable>[];
		return new this(row);
	}

	static where<
		TTable extends PgTable,
		TModel extends Model<TTable>,
		K extends ColumnKey<TTable>,
	>(
		this: ModelConstructor<TTable, TModel>,
		column: K,
		value: TableSelect<TTable>[K],
	): QueryBuilder<TTable, TModel>;
	static where<
		TTable extends PgTable,
		TModel extends Model<TTable>,
		K extends ColumnKey<TTable>,
	>(
		this: ModelConstructor<TTable, TModel>,
		column: K,
		operator: WhereOperator,
		value: TableSelect<TTable>[K] | string,
	): QueryBuilder<TTable, TModel>;
	static where<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
		conditions: Partial<TableSelect<TTable>>,
	): QueryBuilder<TTable, TModel>;
	static where<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
		columnOrMap: ColumnKey<TTable> | Partial<TableSelect<TTable>>,
		...rest: [] | [unknown] | [WhereOperator, unknown]
	): QueryBuilder<TTable, TModel> {
		const qb = new QueryBuilder<TTable, TModel>(this);
		if (typeof columnOrMap === "object" && columnOrMap !== null) {
			return qb.where(columnOrMap);
		}
		if (rest.length === 1) {
			return qb.where(
				columnOrMap,
				rest[0] as TableSelect<TTable>[ColumnKey<TTable>],
			);
		}
		return qb.where(
			columnOrMap,
			rest[0] as WhereOperator,
			rest[1] as TableSelect<TTable>[ColumnKey<TTable>],
		);
	}

	static whereIn<
		TTable extends PgTable,
		TModel extends Model<TTable>,
		K extends ColumnKey<TTable>,
	>(
		this: ModelConstructor<TTable, TModel>,
		column: K,
		values: readonly TableSelect<TTable>[K][],
	): QueryBuilder<TTable, TModel> {
		return new QueryBuilder<TTable, TModel>(this).whereIn(column, values);
	}

	static whereNotIn<
		TTable extends PgTable,
		TModel extends Model<TTable>,
		K extends ColumnKey<TTable>,
	>(
		this: ModelConstructor<TTable, TModel>,
		column: K,
		values: readonly TableSelect<TTable>[K][],
	): QueryBuilder<TTable, TModel> {
		return new QueryBuilder<TTable, TModel>(this).whereNotIn(column, values);
	}

	static whereNull<
		TTable extends PgTable,
		TModel extends Model<TTable>,
		K extends ColumnKey<TTable>,
	>(
		this: ModelConstructor<TTable, TModel>,
		column: K,
	): QueryBuilder<TTable, TModel> {
		return new QueryBuilder<TTable, TModel>(this).whereNull(column);
	}

	static whereNotNull<
		TTable extends PgTable,
		TModel extends Model<TTable>,
		K extends ColumnKey<TTable>,
	>(
		this: ModelConstructor<TTable, TModel>,
		column: K,
	): QueryBuilder<TTable, TModel> {
		return new QueryBuilder<TTable, TModel>(this).whereNotNull(column);
	}

	static orderBy<
		TTable extends PgTable,
		TModel extends Model<TTable>,
		K extends ColumnKey<TTable>,
	>(
		this: ModelConstructor<TTable, TModel>,
		column: K,
		direction: OrderDirection = "asc",
	): QueryBuilder<TTable, TModel> {
		return new QueryBuilder<TTable, TModel>(this).orderBy(column, direction);
	}

	static latest<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
		column?: ColumnKey<TTable>,
	): QueryBuilder<TTable, TModel> {
		return new QueryBuilder<TTable, TModel>(this).latest(column);
	}

	static oldest<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
		column?: ColumnKey<TTable>,
	): QueryBuilder<TTable, TModel> {
		return new QueryBuilder<TTable, TModel>(this).oldest(column);
	}

	static count<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
	): Promise<number> {
		return new QueryBuilder<TTable, TModel>(this).count();
	}

	static exists<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
	): Promise<boolean> {
		return new QueryBuilder<TTable, TModel>(this).exists();
	}

	static destroy<TTable extends PgTable, TModel extends Model<TTable>>(
		this: ModelConstructor<TTable, TModel>,
		ids:
			| TableSelect<TTable>[ColumnKey<TTable>]
			| readonly TableSelect<TTable>[ColumnKey<TTable>][],
	): Promise<number> {
		const list = (
			Array.isArray(ids) ? ids : [ids]
		) as readonly TableSelect<TTable>[ColumnKey<TTable>][];
		if (list.length === 0) return Promise.resolve(0);
		return new QueryBuilder<TTable, TModel>(this)
			.whereIn(this.primaryKey as ColumnKey<TTable>, list)
			.delete();
	}

	private get ctor(): ModelConstructor<TTable, this> {
		return this.constructor as ModelConstructor<TTable, this>;
	}

	private getPrimaryKeyValue(): unknown {
		return (this as unknown as Record<string, unknown>)[this.ctor.primaryKey];
	}

	/**
	 * Assign new attribute values onto this instance without mutating the persisted
	 * `_attributes` snapshot, so `save()` can compute an accurate dirty diff.
	 */
	fill(values: Partial<TableInsert<TTable>>): this {
		Object.assign(this, values);
		return this;
	}

	/**
	 * Persist only columns whose values changed since the last load/save.
	 * Skips the database UPDATE if no columns were modified.
	 */
	async save(): Promise<this> {
		const pk = this.ctor.primaryKey;
		const pkValue = this.getPrimaryKeyValue();
		const dirtyPayload: Record<string, unknown> = {};
		const self = this as unknown as Record<string, unknown>;
		const snapshot = this._attributes as Record<string, unknown>;

		for (const key of Object.keys(snapshot)) {
			if (key !== pk && !Object.is(self[key], snapshot[key])) {
				dirtyPayload[key] = self[key];
			}
		}

		if (Object.keys(dirtyPayload).length === 0) {
			return this;
		}

		const [updated] = await new QueryBuilder<TTable, this>(this.ctor)
			.where(
				pk as ColumnKey<TTable>,
				pkValue as TableSelect<TTable>[ColumnKey<TTable>],
			)
			.update(dirtyPayload as Partial<TableInsert<TTable>>);

		if (!updated) {
			throw new ModelNotFoundError(this.ctor.name, `${pk}=${String(pkValue)}`);
		}

		this._attributes = { ...updated._attributes };
		Object.assign(this, updated._attributes);
		return this;
	}

	async update(values: Partial<TableInsert<TTable>>): Promise<this> {
		this.fill(values);
		return this.save();
	}

	async delete(): Promise<boolean> {
		const pk = this.ctor.primaryKey;
		const pkValue = this.getPrimaryKeyValue();
		const deleted = await new QueryBuilder<TTable, this>(this.ctor)
			.where(
				pk as ColumnKey<TTable>,
				pkValue as TableSelect<TTable>[ColumnKey<TTable>],
			)
			.delete();
		return deleted > 0;
	}

	async refresh(): Promise<this> {
		const pk = this.ctor.primaryKey;
		const pkValue = this.getPrimaryKeyValue();
		const fresh = await new QueryBuilder<TTable, this>(this.ctor)
			.where(
				pk as ColumnKey<TTable>,
				pkValue as TableSelect<TTable>[ColumnKey<TTable>],
			)
			.first();

		if (!fresh) {
			throw new ModelNotFoundError(this.ctor.name, `${pk}=${String(pkValue)}`);
		}

		this._attributes = { ...fresh._attributes };
		Object.assign(this, fresh._attributes);
		return this;
	}

	toJSON(): TableSelect<TTable> {
		const out: Record<string, unknown> = {};
		for (const key of Object.keys(this._attributes)) {
			out[key] = (this as unknown as Record<string, unknown>)[key];
		}
		return out as TableSelect<TTable>;
	}
}

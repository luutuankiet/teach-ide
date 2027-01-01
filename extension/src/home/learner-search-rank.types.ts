// The types of the copied lib/web/server/learner-search-rank.mjs, which has none of its own.
export type RankItem = { id: string; title: string; fields: Record<string, string | string[] | null | undefined>; links?: { to: string; relation: string }[] };
export type RankReason = { field: string; how: 'exact' | 'prefix' | 'typo' | 'alias'; term: string; group: number | null };
export type Ranked<T extends RankItem> = {
  item: T; score: number; full: boolean; strong: boolean; words: string[]; matched: string[]; reason: RankReason | null;
  via: { item: T; relation: string; forward: boolean } | null;
};
export type RankIndex<T extends RankItem> = { items: T[] };
/** What `nameMatchOf` reads of an item. `place` is the folder of the set. */
export type NamedItem = { kind: string; title: string; displayTitle?: string; place?: string; displayPlace?: string; open?: { path: string } };
export declare function typedName(query: string): string;
export declare function nameMatchOf(item: NamedItem, name: string): 'title' | 'folder' | null;
export declare function looksLikeName(name: string): boolean;
export declare const ALIAS_GROUPS: string[][];
export declare function wordsOf(value: unknown): string[];
export declare function buildIndex<T extends RankItem>(items: T[], aliasGroups?: string[][]): RankIndex<T>;
export declare function rank<T extends RankItem>(index: RankIndex<T>, query: string): Ranked<T>[];
export declare function hasFullMatch(ranked: Ranked<RankItem>[]): boolean;

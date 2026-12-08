declare module 'json-server/lib/parse-where.js' {
  export function parseWhere(query: string): Record<string, unknown>;
}

declare module 'json-server/lib/matches-where.js' {
  export function matchesWhere(item: Record<string, unknown>, where: Record<string, unknown>): boolean;
}

declare module 'json-server/lib/paginate.js' {
  export function paginate<T>(items: T[], page: number, perPage: number): unknown;
}

declare module 'sort-on' {
  export default function sortOn<T>(items: T[], property: string | string[]): T[];
}

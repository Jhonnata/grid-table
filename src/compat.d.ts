export {};
declare global {
  interface ObjectConstructor {
    fromEntries<T = unknown>(entries: Iterable<readonly [PropertyKey, T]>): { [key: string]: T };
  }
  interface Array<T> {
    at(index: number): T | undefined;
  }
}

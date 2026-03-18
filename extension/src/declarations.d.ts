/**
 * @fileoverview TypeScript declarations for non-TS module imports.
 */

declare module '*.css' {
  const content: string;
  export default content;
}

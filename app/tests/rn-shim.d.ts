declare module 'react-native' {
  export const Platform: { OS: string };
}
declare const process: { env: Record<string, string | undefined> };
declare function require(id: string): number;

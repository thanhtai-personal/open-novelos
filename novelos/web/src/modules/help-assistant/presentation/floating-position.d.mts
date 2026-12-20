export type FloatingPosition = { left: number; top: number };

export declare const FLOATING_POSITION_STORAGE_KEY: string;

export declare function clampFloatingPosition(
  position: FloatingPosition,
  viewport: { width: number; height: number },
  elementSize: { width: number; height: number },
  margin?: number,
): FloatingPosition;

export declare function readFloatingPosition(
  storage: { getItem(key: string): string | null },
  key?: string,
): FloatingPosition | null;

export declare function writeFloatingPosition(
  storage: { setItem(key: string, value: string): void },
  position: FloatingPosition,
  key?: string,
): void;

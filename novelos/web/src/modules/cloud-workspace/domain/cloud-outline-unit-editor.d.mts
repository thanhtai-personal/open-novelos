export function addOutlineUnit<T extends { stableId: string; parentId?: string | null; order: number; [key: string]: unknown }>(
  units: T[],
  parentId?: string | null,
  createId?: () => string,
): T[];

export function updateOutlineUnit<T extends { stableId: string; [key: string]: unknown }>(
  units: T[],
  stableId: string,
  patch: Partial<T>,
): T[];

export function addOutlineUnitReference<T extends { stableId: string; references?: Array<{ type: string; id: string }>; [key: string]: unknown }>(
  units: T[],
  stableId: string,
): T[];

export function updateOutlineUnitReference<T extends { stableId: string; references?: Array<{ type: string; id: string }>; [key: string]: unknown }>(
  units: T[],
  stableId: string,
  referenceIndex: number,
  patch: Partial<{ type: string; id: string }>,
): T[];

export function removeOutlineUnitReference<T extends { stableId: string; references?: Array<{ type: string; id: string }>; [key: string]: unknown }>(
  units: T[],
  stableId: string,
  referenceIndex: number,
): T[];

export function removeOutlineUnit<T extends { stableId: string; parentId?: string | null; [key: string]: unknown }>(
  units: T[],
  stableId: string,
): T[];

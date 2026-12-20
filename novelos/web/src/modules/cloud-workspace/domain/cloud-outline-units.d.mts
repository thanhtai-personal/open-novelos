export type CloudOutlineUnit = Record<string, unknown> & {
  stableId: string;
  type: string;
  title: string;
  order: number;
  parentId: string | null;
};

export function parseCloudOutlineUnitsDraft(draft: string): {
  units: CloudOutlineUnit[] | null;
  error: string | null;
};

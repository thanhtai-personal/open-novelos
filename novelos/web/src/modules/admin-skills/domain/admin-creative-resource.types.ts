export type AdminCreativeResourceType = "MOTIF" | "STYLE";

export type AdminCreativeResourceProject = {
  id: string;
  name: string;
  slug: string;
};

export type AdminCreativeResource = {
  id: string;
  type: AdminCreativeResourceType;
  projectId: string | null;
  project: AdminCreativeResourceProject | null;
  name: string;
  summary: string;
  descriptionMd: string;
  category: string;
  status: string;
  tags: string[];
  usageCount: number;
  approvedUsageCount: number;
  lastUsedAt: string | null;
  overuseUsageCount?: number;
  overuseWarningThreshold?: number;
  sourceRef: string | null;
  updatedAt: string;
  source?: string | null;
  origin?: string | null;
  creativeScope?: string;
};

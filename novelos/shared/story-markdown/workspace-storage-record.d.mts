export type WorkspaceStorageRecordType =
  | 'DOCUMENT'
  | 'ENTITY'
  | 'IDEA'
  | 'MOTIF'
  | 'SKILL'
  | 'PROJECT_DATA';

/** Canonical provider-neutral content record exchanged by workspace adapters. */
export interface WorkspaceStorageRecord {
  syncId: string;
  recordType: WorkspaceStorageRecordType;
  subtype: string;
  title: string;
  sourceRef: string;
  status: string;
  contentMd: string;
  contentJson: Record<string, unknown> | null;
  contentHash: string;
  deleted?: boolean;
  localPath?: string;
  cloudId?: string;
  revision?: number;
  versionId?: string;
  skillProvenanceSourceVersionId?: string | null;
  versionNumber?: number;
  versionKind?: 'WORKING' | 'RELEASE' | 'PROPOSAL' | 'RAW' | 'EDIT' | 'APPROVED' | 'PUBLIC';
  /** Chapter document metadata; kept outside prose/content hashing. */
  chapterNumber?: number;
}

export interface WorkspaceStorageProjectIdentity {
  id: string;
  syncId: string;
}

export interface WorkspaceStorageSnapshot<TProject extends WorkspaceStorageProjectIdentity = WorkspaceStorageProjectIdentity> {
  providerId: string;
  project: TProject;
  records: WorkspaceStorageRecord[];
  cursor?: string | null;
}

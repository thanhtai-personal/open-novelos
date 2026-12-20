export type IdeaStatus =
  | 'NEW'
  | 'CANDIDATE'
  | 'ADOPTED'
  | 'PARKED'
  | 'REJECTED'
  | 'DELETED';
export type IdeaType =
  | 'ARC'
  | 'SCENE'
  | 'FORESHADOW'
  | 'MYSTERY'
  | 'CHARACTER'
  | 'WORLDBUILDING'
  | 'PAYOFF'
  | 'CRAFT'
  | 'OTHER';
export type IdeaPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type WorkspaceIdeaRecord = {
  id: string;
  title: string;
  status: IdeaStatus;
  type: IdeaType;
  role: 'PROJECT';
  scope: string;
  priority: IdeaPriority;
  origin: string;
  tags: string;
  ownerLinks: string;
  patternId: string;
  motifFamilies: string;
  storyFunctions: string;
  pressureAxes: string;
  retrievalKeys: string;
  sourceWorks: string;
  useWhen: string;
  avoidWhen: string;
  createdProjectId?: string;
  createdByUserId?: string;
  createdByDisplayName?: string | null;
  createdByEmail?: string | null;
  createdAt?: string;
  updatedAt?: string;
  summary: string;
  storyValue: string;
  constraints: string;
  notes: string;
  file: string;
  archived?: boolean;
};

export type WorkspaceIdeaMutation = Partial<
  Pick<
    WorkspaceIdeaRecord,
    | 'id'
    | 'title'
    | 'status'
    | 'type'
    | 'scope'
    | 'priority'
    | 'origin'
    | 'tags'
    | 'ownerLinks'
    | 'summary'
    | 'storyValue'
    | 'constraints'
    | 'notes'
    | 'createdProjectId'
  >
>;

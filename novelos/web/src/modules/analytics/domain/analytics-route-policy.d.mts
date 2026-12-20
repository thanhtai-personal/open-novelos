export type ProjectOpenTrackingKey = {
  projectId: string;
  consentRevision: number;
};

export function shouldTrackProjectOpen(
  previous: ProjectOpenTrackingKey | null,
  projectId: string,
  consentRevision: number,
): boolean;

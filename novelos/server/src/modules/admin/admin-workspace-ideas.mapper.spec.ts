import { BadRequestException } from '@nestjs/common';
import {
  AdminWorkspaceIdeasMapper,
  type AdminWorkspaceIdeaRow,
} from '@server/root/modules/admin/mappers/AdminWorkspaceIdeas.mapper';

const row: AdminWorkspaceIdeaRow = {
  id: 42,
  title: 'A story seed',
  status: 'CANDIDATE',
  type: 'ARC',
  scope: 'OPEN',
  priority: 'HIGH',
  origin: 'WORKSPACE',
  tags: 'mystery, xianxia',
  owner_links: 'character:linh',
  summary: 'A short premise.',
  story_value: 'A consequential choice.',
  constraints: 'Outside project canon.',
  notes: 'Review the ending.',
  created_project_ref: null,
  created_by_user_id: 'author-123',
  created_at: '2026-09-13T12:00:00.000Z',
  updated_at: '2026-09-13T12:30:00.000Z',
  is_archived: false,
};

describe('AdminWorkspaceIdeasMapper', () => {
  const mapper = new AdminWorkspaceIdeasMapper();

  it('maps Cloud columns to the existing workspace idea view with a stable public id', () => {
    expect(mapper.map(row)).toEqual({
      id: 'WIDEA-0042',
      title: 'A story seed',
      status: 'CANDIDATE',
      type: 'ARC',
      role: 'PROJECT',
      scope: 'OPEN',
      priority: 'HIGH',
      origin: 'WORKSPACE',
      tags: 'mystery, xianxia',
      ownerLinks: 'character:linh',
      patternId: '',
      motifFamilies: '',
      storyFunctions: '',
      pressureAxes: '',
      retrievalKeys: '',
      sourceWorks: '',
      useWhen: '',
      avoidWhen: '',
      createdProjectId: undefined,
      createdByUserId: 'author-123',
      createdAt: '2026-09-13T12:00:00.000Z',
      updatedAt: '2026-09-13T12:30:00.000Z',
      summary: 'A short premise.',
      storyValue: 'A consequential choice.',
      constraints: 'Outside project canon.',
      notes: 'Review the ending.',
      file: '',
      archived: false,
    });
  });

  it('maps collections through the same projection', () => {
    expect(mapper.maps([row])).toEqual([mapper.map(row)]);
  });

  it('accepts only WIDEA identifiers when resolving Cloud rows', () => {
    expect(mapper.parseId('WIDEA-0042')).toBe(42);
    expect(() => mapper.parseId('idea-42')).toThrow(BadRequestException);
    expect(() => mapper.parseId('WIDEA-0')).toThrow(BadRequestException);
  });
});

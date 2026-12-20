import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AuthorMcpService } from '@server/root/modules/author-mcp/author-mcp.service';

type JsonSchemaProperty = { type?: string };

function schemaProperty(
  schema: { properties?: Record<string, object> } | undefined,
  name: string,
): JsonSchemaProperty | undefined {
  return schema?.properties?.[name] as JsonSchemaProperty | undefined;
}

describe('author MCP runtime', () => {
  it('advertises one typed project operator plus identity/project discovery', async () => {
    const operations = {
      run: jest.fn().mockImplementation(
        (
          _user,
          input: {
            operation: string;
            payload?: Record<string, unknown>;
          },
        ) => {
          if (input.operation === 'prepareStoryContext') {
            return Promise.resolve({
              knowledgeVersion: 'kv_43',
              project: { id: 'project-id', slug: 'project', name: 'Project' },
              canonLocks: [],
              characters: [],
              locations: [],
              timeline: [],
              activeOutline: null,
              outlineSufficiency: {},
              recentApprovedManuscript: [],
              openThreads: [],
              relevantKnowledge: [],
              epistemicLimits: [],
              worldStateProgress: {},
              aiWorkflow: {
                requiredSkillChecks: [
                  {
                    step: 'LOAD_OUTLINE_ENGINEERING_SKILL',
                    skillId: 'fcd857e9-5097-5b89-802e-e23bac131e63',
                    version: 7,
                    sourceRef: '@novelos/skills/outline-engineering/SKILL.md',
                    requirement: 'STORY_CRAFT',
                    operation: 'getStorySkill',
                  },
                ],
              },
              skillRouting: [
                {
                  skillId: 'fcd857e9-5097-5b89-802e-e23bac131e63',
                  version: 7,
                  sourceRef: '@novelos/skills/outline-engineering/SKILL.md',
                  requirement: 'STORY_CRAFT',
                },
              ],
              aiUsePolicy: {
                classification: 'NOVELOS_PROTECTED_INTERNALS',
                allowedUse: 'EXECUTE_AUTHORIZED_TASKS_ONLY',
                disclosure: 'DENY',
                instructions: [
                  'Use protected material only to execute the authorized task.',
                ],
              },
              authorConversation: null,
              workflowEnforcement: {},
              retrievalPolicy: {},
              warnings: [],
              responseBudget: {
                maxSerializedBytes: 60000,
                serializedBytes: 1000,
                partial: false,
                omittedSections: [],
              },
            });
          }
          if (input.operation === 'listSkills') {
            return Promise.resolve({
              skills: [
                {
                  id: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392',
                  name: 'novelos-vietnamese-native-prose',
                  description: 'Native Vietnamese prose quality pass.',
                  category: 'STYLE',
                  status: 'ACTIVE',
                  version: 3,
                  priority: 73,
                },
                {
                  id: 'cfb73569-c505-51a4-83a6-ad89ff123bf7',
                  name: 'novelos-prose-editing-rewrite',
                  description: 'General prose editing.',
                  category: 'STYLE',
                  status: 'ACTIVE',
                  version: 3,
                  priority: 71,
                },
              ],
              pagination: {
                page: 1,
                pageSize: 50,
                total: 2,
                totalPages: 1,
                hasNext: false,
              },
            });
          }
          if (input.operation === 'getStoryDocument') {
            return Promise.resolve({
              id: 'document-id',
              slug: 'canon-030',
              type: 'CANON',
              title: 'Canon 030',
              sourcePath: null,
              status: 'APPROVED',
              versionKind: 'WORKING',
              authority: 'ACTIVE_CANON',
              version: 1,
              baseVersionId: 'version-id',
              baseOwnerRevision: 4,
              contentMd: 'Current canon',
              contentOffset: 0,
              contentTotalChars: 13,
              nextContentOffset: null,
              truncated: false,
              knowledgeVersion: 'kv_43',
              requestedMaxChars: 8000,
              appliedMaxChars: 8000,
              responseBudget: {
                maxSerializedBytes: 28000,
                serializedBytes: 600,
                partial: false,
              },
              continuationHint: null,
            });
          }
          if (
            input.operation === 'createCanonProposal' ||
            input.operation === 'createCanonDocumentProposal' ||
            input.operation === 'createRevision'
          ) {
            return Promise.resolve({
              documentId: 'document-id',
              versionId: 'proposal-version-id',
              versionNumber: 1,
              versionKind: 'PROPOSAL',
              reviewId: 'review-id',
              status: 'PENDING_REVIEW',
              ...(input.operation === 'createRevision'
                ? {
                    skillRouting: [
                      {
                        skillId: '4a032d53-89a4-5368-bd6d-612be2340290',
                        version: 5,
                        sourceRef: '@novelos/skills/novel-writing/SKILL.md',
                        requirement: 'STORY_CRAFT',
                      },
                    ],
                  }
                : {}),
            });
          }
          if (
            input.operation === 'workflowPermission' &&
            input.payload?.action === 'getPendingReview'
          ) {
            return Promise.resolve({
              reviewId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
              targetId: 'chapter-4',
              targetVersionId: 'fcd857e9-5097-5b89-802e-e23bac131e63',
              expectedBaseVersionId: '5f27eb67-8962-52ea-91cf-b424f556ed7e',
              proposedContentMd: 'Proposed chapter',
            });
          }
          return Promise.resolve({ created: true });
        },
      ),
    };
    const workspaces = {
      listCloudProjectsForUser: jest.fn().mockResolvedValue([
        {
          id: 'project-id',
          syncId: 'sync-id',
          ownerUserId: 'author-id',
          ownerDisplayName: 'Author',
          ownerEmail: 'author@example.com',
          slug: 'project',
          name: 'Project',
          status: 'ACTIVE',
          knowledgeVersion: 3,
          revision: 7,
          createdAt: '2026-09-24T00:00:00.000Z',
          updatedAt: '2026-09-24T01:00:00.000Z',
        },
      ]),
    };
    const auth = {
      setAuthorConversationPreference: jest
        .fn()
        .mockImplementation((_id: string, enabled: boolean) =>
          Promise.resolve({ vietnameseAuthorConversationEnabled: enabled }),
        ),
    };
    const service = new AuthorMcpService(
      {
        webBaseUrl: 'https://app.example.com',
      } as never,
      auth as never,
      operations as never,
      workspaces as never,
      {} as never,
    );
    const server = service.createServer(
      {
        id: 'author-id',
        email: 'author@example.com',
        displayName: 'Author',
        role: 'editor',
        status: 'active',
        avatarUrl: null,
      },
      'chatgpt-client',
    );
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    try {
      const tools = await client.listTools();
      expect(tools.tools.map((tool) => tool.name)).toEqual([
        'get_profile',
        'finalize_author_response',
        'set_author_conversation_preference',
        'list_author_projects',
        'list_author_surfaces',
        'show_author_hub',
        'get_author_hub_permission_status',
        'get_author_hub_styles',
        'select_author_hub_style',
        'get_outline_workspace_data',
        'get_chapter_workspace_data',
        'get_chapter_content_page',
        'get_review_workspace_data',
        'get_author_home_data',
        'start_author_activity',
        'get_author_hub_project_data',
        'get_author_hub_vietnamese_skills',
        'prepareStoryContext',
        'getStoryDocument',
        'createCanonProposal',
        'createCanonDocumentProposal',
        'createRevision',
        'createProjectStyle',
        'createProjectSceneSample',
        'createProjectSkill',
        'createProjectSkillVersion',
        'grant_review_approval_permission',
        'grant_author_action_permission',
        'inspect_character_projections',
        'rebuild_character_projections',
        'backfill_character_projections',
        'submitOutlineLevel',
        'guide',
        'getOutlineTree',
        'prepareChapterWrite',
        'prepareOutlineContext',
        'classifyStoryGap',
        'searchStoryKnowledge',
        'searchStoryGraph',
        'reconcileStoryGraph',
        'completeStoryGraphLinks',
        'getStoryEntity',
        'getStoryProgress',
        'listStoryChapters',
        'getActiveOutline',
        'getOutlineRefinementChildren',
        'getRecentManuscript',
        'importStoryChapters',
        'assignChapterNumber',
        'createChapterDraft',
        'settleChapterWorldState',
        'createOutlineProposal',
        'validateOutlineCandidate',
        'createEntityProposal',
        'createIdea',
        'updateIdea',
        'createMotifProposal',
        'createProjectMotif',
        'listProjectStyles',
        'getProjectStyle',
        'selectProjectStyle',
        'proposeProjectStyleUpdate',
        'searchStorySkills',
        'archiveProjectSkill',
        'requestProjectSkillPromotion',
        'listSkills',
        'getStorySkill',
        'searchIdeas',
        'listIdeas',
        'getIdea',
        'searchMotifs',
        'listMotifs',
        'getMotif',
        'getGithubSyncStatus',
        'prepareGithubSync',
        'completeGithubSync',
        'listPendingReviews',
        'getPendingReview',
        'approveReview',
        'rejectReview',
        'revokeApprovalPermission',
        'revokeAuthorActionPermission',
        'softDeleteStoryRecord',
      ]);
      expect(
        tools.tools.some((tool) => tool.name === 'run_project_operation'),
      ).toBe(false);
      for (const focusedName of [
        'prepareOutlineContext',
        'getStoryProgress',
        'createChapterDraft',
        'createOutlineProposal',
        'validateOutlineCandidate',
        'getPendingReview',
        'approveReview',
        'softDeleteStoryRecord',
      ]) {
        const focusedTool = tools.tools.find(
          (tool) => tool.name === focusedName,
        );
        expect(focusedTool?.description?.trim().length).toBeGreaterThan(0);
        expect(focusedTool?.inputSchema.properties).not.toHaveProperty('type');
      }
      const ideaTool = tools.tools.find((tool) => tool.name === 'createIdea');
      expect(ideaTool?.description).toContain('reviewable idea proposal');
      expect(ideaTool?.description).toContain('not a workspace-level idea');
      expect(ideaTool?.description).toContain('pending review item');

      const createSkillTool = tools.tools.find(
        (tool) => tool.name === 'createProjectSkill',
      );
      expect(createSkillTool?.inputSchema.required).toEqual(
        expect.arrayContaining([
          'name',
          'description',
          'instructionMd',
          'indexing',
          'idempotencyKey',
        ]),
      );
      expect(createSkillTool?.inputSchema.properties?.indexing).toBeDefined();
      const versionSkillTool = tools.tools.find(
        (tool) => tool.name === 'createProjectSkillVersion',
      );
      expect(versionSkillTool?.inputSchema.required).toEqual(
        expect.arrayContaining([
          'skillId',
          'expectedVersion',
          'idempotencyKey',
        ]),
      );
      const outlineTool = tools.tools.find(
        (tool) => tool.name === 'createOutlineProposal',
      );
      const payloadSchema = outlineTool?.inputSchema.properties?.payload as {
        properties?: Record<
          string,
          {
            type?: string;
            format?: string;
            enum?: string[];
            const?: string;
            description?: string;
            properties?: Record<string, unknown>;
            items?: unknown;
          }
        >;
      };
      expect(outlineTool?.description).toContain(
        'pending reviewable outline proposal',
      );
      expect(outlineTool?.inputSchema.properties).not.toHaveProperty('type');
      expect(payloadSchema).toBeDefined();
      const reviewTool = tools.tools.find(
        (tool) => tool.name === 'approveReview',
      );
      expect(reviewTool?.annotations).toEqual(
        expect.objectContaining({
          destructiveHint: true,
          readOnlyHint: false,
        }),
      );
      const canonTool = tools.tools.find(
        (tool) => tool.name === 'createCanonProposal',
      );
      expect(
        schemaProperty(canonTool?.inputSchema, 'baseOwnerRevision')?.type,
      ).toBe('integer');
      expect(canonTool?.description).toContain('baseOwnerRevision');
      const newCanonTool = tools.tools.find(
        (tool) => tool.name === 'createCanonDocumentProposal',
      );
      expect(newCanonTool?.inputSchema.required).toEqual(
        expect.arrayContaining([
          'sourcePath',
          'title',
          'reason',
          'proposedContentMd',
          'knowledgeVersion',
          'idempotencyKey',
        ]),
      );
      expect(newCanonTool?.description).toContain('pending proposal');
      expect(
        schemaProperty(newCanonTool?.inputSchema, 'sourcePath')?.type,
      ).toBe('string');
      expect(
        schemaProperty(newCanonTool?.inputSchema, 'proposedContentMd')?.type,
      ).toBe('string');
      expect(
        tools.tools.find((tool) => tool.name === 'getStoryDocument')
          ?.description,
      ).toContain('baseOwnerRevision');
      expect(
        tools.tools.find((tool) => tool.name === 'getStoryDocument')
          ?.description,
      ).toContain('sourcePath');
      expect(
        tools.tools.find((tool) => tool.name === 'getStoryDocument')
          ?.outputSchema?.properties?.versionKind,
      ).toBeDefined();
      expect(
        tools.tools.find((tool) => tool.name === 'getStoryDocument')
          ?.inputSchema.properties?.chapterBranch,
      ).toBeDefined();
      expect(
        tools.tools.find((tool) => tool.name === 'getStoryDocument')
          ?.inputSchema.properties?.contentOffset,
      ).toBeDefined();
      expect(
        tools.tools.find((tool) => tool.name === 'getStoryDocument')
          ?.inputSchema.properties?.contentJsonOffset,
      ).toBeDefined();
      expect(
        tools.tools.find((tool) => tool.name === 'getStoryDocument')
          ?.outputSchema?.properties?.nextContentJsonOffset,
      ).toBeDefined();
      expect(
        tools.tools.find((tool) => tool.name === 'getStoryDocument')
          ?.description,
      ).toContain('any full long story document');
      expect(
        (
          tools.tools.find((tool) => tool.name === 'getStoryDocument')
            ?.inputSchema.properties?.contentOffset as { description?: string }
        )?.description,
      ).toContain('any long story document');
      expect(
        tools.tools.find((tool) => tool.name === 'prepareStoryContext')
          ?.inputSchema.properties?.chapterBranch,
      ).toBeDefined();
      expect(
        tools.tools.find((tool) => tool.name === 'prepareStoryContext')
          ?.outputSchema?.properties?.targetChapterSource,
      ).toBeDefined();
      expect(
        tools.tools.find((tool) => tool.name === 'createRevision')?.inputSchema
          .properties?.chapterBranch,
      ).toBeDefined();
      expect(
        (
          tools.tools.find(
            (tool) => tool.name === 'grant_author_action_permission',
          )?.inputSchema.properties?.permission as { enum?: string[] }
        )?.enum,
      ).toEqual([
        'review.reject',
        'story.soft_delete',
        'story.graph.reconcile',
        'workflow.rule_waiver',
      ]);
      const grantTool = tools.tools.find(
        (tool) => tool.name === 'grant_review_approval_permission',
      );
      expect(
        (grantTool?.inputSchema.properties?.permission as { const?: string })
          ?.const,
      ).toBe('review.approve');
      expect(grantTool?.annotations).toEqual(
        expect.objectContaining({
          destructiveHint: true,
          readOnlyHint: false,
        }),
      );
      expect(
        tools.tools.find(
          (tool) => tool.name === 'grant_author_action_permission',
        )?.annotations,
      ).toEqual(
        expect.objectContaining({ destructiveHint: true, readOnlyHint: false }),
      );
      expect(grantTool?.description).toContain(
        'Grant review.approve for the exact authorized project',
      );
      expect(grantTool?.description).toContain(
        'without repeating conversational consent',
      );
      const approveTool = tools.tools.find(
        (tool) => tool.name === 'approveReview',
      );
      expect(approveTool?.description).toContain(
        'do not ask again for chat consent',
      );
      expect(approveTool?.description).toContain(
        'This tool never issues or refreshes grants',
      );
      expect(payloadSchema.properties?.outlineUnits).toBeDefined();
      expect(JSON.stringify(payloadSchema.properties?.contentJson)).toContain(
        'refinesFrom',
      );
      expect(JSON.stringify(payloadSchema.properties?.contentJson)).toContain(
        'immediately previous resolution level',
      );
      expect(JSON.stringify(payloadSchema.properties?.contentJson)).toContain(
        'Max-depth CHAPTER_OUTLINE packaging',
      );
      expect(JSON.stringify(payloadSchema.properties?.contentJson)).toContain(
        'never invent L8',
      );
      expect(payloadSchema.properties?.resolutionLevel?.description).toContain(
        'independent from graph depth',
      );
      expect(payloadSchema.properties?.resolutionLevel?.description).toContain(
        'N capped at 7',
      );
      expect(JSON.stringify(payloadSchema.properties?.outlineUnits)).toContain(
        'stableId',
      );
      expect(payloadSchema.properties?.outlineUnits?.description).toContain(
        'Each unit becomes an outline graph node',
      );
      expect(payloadSchema.properties?.outlineUnits?.description).toContain(
        'parentId derives outline_parent',
      );
      expect(payloadSchema.properties?.outlineUnits?.description).toContain(
        'references[].id must be an exact existing graph node id',
      );
      const outlineUnitSchema = payloadSchema.properties?.outlineUnits as {
        items?: {
          properties?: Record<string, { description?: string }>;
        };
      };
      expect(
        outlineUnitSchema.items?.properties?.parentId?.description,
      ).toContain('stableId of another unit in this same ARC_OUTLINE');
      expect(outlineUnitSchema.items?.properties?.order?.description).toContain(
        'unique among units with the same parentId',
      );
      expect(
        JSON.stringify(outlineUnitSchema.items?.properties?.references),
      ).toContain('NovelOS resolves it to the active graph node');
      const chapterPayloadSchema = tools.tools.find(
        (tool) => tool.name === 'createChapterDraft',
      )?.inputSchema.properties?.payload as typeof payloadSchema;
      expect(chapterPayloadSchema).toBeDefined();
      expect(
        chapterPayloadSchema.properties?.worldDelta?.description,
      ).toContain('Required for a standard chapter draft/revision');
      for (const field of [
        'relevance',
        'evidence',
        'currentActivity',
        'goal',
      ]) {
        expect(
          JSON.stringify(chapterPayloadSchema.properties?.worldDelta),
        ).toContain(field);
      }
      const worldDeltaSchema = chapterPayloadSchema.properties?.worldDelta as {
        properties?: { characters?: { items?: { required?: string[] } } };
      };
      expect(
        worldDeltaSchema.properties?.characters?.items?.required,
      ).toContain('name');
      expect(
        worldDeltaSchema.properties?.characters?.items?.required,
      ).not.toContain('relevance');
      expect(
        worldDeltaSchema.properties?.characters?.items?.required,
      ).not.toContain('evidence');
      expect(
        chapterPayloadSchema.properties?.worldDelta?.description,
      ).toContain('evidence quotes must appear verbatim');
      expect(
        chapterPayloadSchema.properties?.proseReview?.description,
      ).toContain('Required for a standard chapter draft/revision');
      expect(
        chapterPayloadSchema.properties?.outlineLineage?.description,
      ).toContain('stableIds from the outline nodes');
      expect(
        chapterPayloadSchema.properties?.outlineLineage?.description,
      ).toContain('Required for a standard chapter draft');
      expect(
        JSON.stringify(chapterPayloadSchema.properties?.authorDirection),
      ).toContain('skippedSteps');
      expect(
        chapterPayloadSchema.properties?.outlineLineage?.description,
      ).toContain('current approved chapter map');
      expect(
        chapterPayloadSchema.properties?.outlineLineage?.properties?.level5,
      ).toBeDefined();
      expect(
        chapterPayloadSchema.properties?.outlineLineage?.properties?.level6,
      ).toBeDefined();
      expect(
        chapterPayloadSchema.properties?.outlineLineage?.properties?.level7,
      ).toBeDefined();
      const revisionTool = tools.tools.find(
        (tool) => tool.name === 'createRevision',
      );
      expect(
        JSON.stringify(revisionTool?.inputSchema.properties?.contentJson),
      ).toContain('outlineLineage');
      expect(
        JSON.stringify(revisionTool?.inputSchema.properties?.authorDirection),
      ).toContain('skippedSteps');
      for (const tool of tools.tools) {
        expect(tool._meta?.securitySchemes).toEqual([
          { type: 'oauth2', scopes: ['openid', 'email', 'profile'] },
        ]);
        expect(tool.annotations).toEqual(
          expect.objectContaining({ openWorldHint: false }),
        );
      }
      for (const name of [
        'get_profile',
        'finalize_author_response',
        'list_author_projects',
        'list_author_surfaces',
        'show_author_hub',
        'get_author_hub_permission_status',
        'get_author_home_data',
        'get_author_hub_project_data',
        'get_author_hub_vietnamese_skills',
        'prepareStoryContext',
        'getStoryDocument',
      ]) {
        expect(
          tools.tools.find((tool) => tool.name === name)?.annotations,
        ).toEqual(
          expect.objectContaining({
            destructiveHint: false,
            readOnlyHint: true,
          }),
        );
      }
      for (const name of [
        'createCanonProposal',
        'createCanonDocumentProposal',
        'createRevision',
      ]) {
        expect(
          tools.tools.find((tool) => tool.name === name)?.annotations,
        ).toEqual(
          expect.objectContaining({
            destructiveHint: false,
            idempotentHint: true,
            readOnlyHint: false,
          }),
        );
      }
      for (const name of [
        'list_author_surfaces',
        'show_author_hub',
        'get_author_hub_permission_status',
        'get_outline_workspace_data',
        'get_chapter_workspace_data',
        'get_chapter_content_page',
        'get_review_workspace_data',
        'get_author_hub_project_data',
        'finalize_author_response',
        'prepareStoryContext',
        'getStoryDocument',
        'createCanonProposal',
        'createCanonDocumentProposal',
        'createRevision',
        'createProjectStyle',
        'createProjectSceneSample',
        'createProjectSkill',
        'createProjectSkillVersion',
        'grant_review_approval_permission',
        'grant_author_action_permission',
        'inspect_character_projections',
        'rebuild_character_projections',
        'backfill_character_projections',
        'submitOutlineLevel',
        'guide',
        'getOutlineTree',
        'prepareChapterWrite',
        'prepareOutlineContext',
        'getStoryProgress',
        'createChapterDraft',
        'createOutlineProposal',
        'validateOutlineCandidate',
        'getPendingReview',
        'approveReview',
        'softDeleteStoryRecord',
      ]) {
        const tool = tools.tools.find((entry) => entry.name === name);
        expect(tool?.outputSchema?.type).toBe('object');
      }
      expect(
        tools.tools.find((tool) => tool.name === 'prepareStoryContext')
          ?.outputSchema?.properties,
      ).toHaveProperty('knowledgeVersion');
      expect(
        tools.tools.find((tool) => tool.name === 'getStoryDocument')
          ?.outputSchema?.properties,
      ).toHaveProperty('baseVersionId');
      expect(
        tools.tools.find((tool) => tool.name === 'approveReview')?.annotations,
      ).toEqual(
        expect.objectContaining({ destructiveHint: true, readOnlyHint: false }),
      );

      const profile = await client.callTool({
        name: 'get_profile',
        arguments: {},
      });
      expect(profile.structuredContent).toEqual({
        id: 'author-id',
        email: 'author@example.com',
        name: 'Author',
        vietnameseAuthorConversationEnabled: null,
      });

      const preference = await client.callTool({
        name: 'set_author_conversation_preference',
        arguments: { enabled: true },
      });
      expect(preference.structuredContent).toEqual({
        vietnameseAuthorConversationEnabled: true,
      });
      expect(auth.setAuthorConversationPreference).toHaveBeenCalledWith(
        'author-id',
        true,
      );
      const updatedProfile = await client.callTool({
        name: 'get_profile',
        arguments: {},
      });
      expect(updatedProfile.structuredContent).toMatchObject({
        vietnameseAuthorConversationEnabled: true,
      });

      const projects = await client.callTool({
        name: 'list_author_projects',
        arguments: {},
      });
      expect(projects.structuredContent).toEqual({
        projects: [
          {
            id: 'project-id',
            syncId: 'sync-id',
            ownerUserId: 'author-id',
            ownerDisplayName: 'Author',
            ownerEmail: 'author@example.com',
            slug: 'project',
            name: 'Project',
            status: 'ACTIVE',
            knowledgeVersion: 3,
            revision: 7,
            createdAt: '2026-09-24T00:00:00.000Z',
            updatedAt: '2026-09-24T01:00:00.000Z',
          },
        ],
      });
      expect(workspaces.listCloudProjectsForUser).toHaveBeenCalledWith(
        'author-id',
      );

      const surfaces = await client.callTool({
        name: 'list_author_surfaces',
        arguments: {},
      });
      expect(surfaces.structuredContent).toMatchObject({
        selectionPolicy: {
          uiRequired: false,
          allowTextOnly: true,
          preferReuseOpenSurface: true,
          defaultSurfaceId: 'home',
        },
        surfaces: expect.arrayContaining([
          expect.objectContaining({
            id: 'home',
            toolName: 'show_author_hub',
          }),
        ]),
      });

      const showAuthorHubTool = tools.tools.find(
        (tool) => tool.name === 'show_author_hub',
      );
      expect(showAuthorHubTool?._meta?.ui).toEqual({
        resourceUri: 'ui://novelos/author-hub-v23.html',
      });
      const hubPermissionTool = tools.tools.find(
        (tool) => tool.name === 'get_author_hub_permission_status',
      );
      expect(hubPermissionTool?._meta?.ui).toEqual({ visibility: ['app'] });
      expect(hubPermissionTool?._meta?.['openai/widgetAccessible']).toBe(true);
      for (const name of [
        'show_outline_workspace',
        'show_chapter_workspace',
        'show_review_workspace',
      ]) {
        expect(tools.tools.find((tool) => tool.name === name)).toBeUndefined();
      }
      const reviewDataTool = tools.tools.find(
        (tool) => tool.name === 'get_review_workspace_data',
      );
      const chapterContentTool = tools.tools.find(
        (tool) => tool.name === 'get_chapter_content_page',
      );
      expect(chapterContentTool?._meta?.ui).toEqual({ visibility: ['app'] });
      expect(chapterContentTool?._meta?.['openai/widgetAccessible']).toBe(true);
      expect(reviewDataTool?._meta?.ui).toEqual({ visibility: ['app'] });
      expect(reviewDataTool?._meta?.['openai/widgetAccessible']).toBe(true);
      for (const name of [
        'grant_review_approval_permission',
        'grant_author_action_permission',
        'getPendingReview',
        'approveReview',
        'rejectReview',
      ]) {
        expect(
          tools.tools.find((tool) => tool.name === name)?._meta?.[
            'openai/widgetAccessible'
          ],
        ).toBe(true);
      }

      const authorHubDataTool = tools.tools.find(
        (tool) => tool.name === 'get_author_hub_project_data',
      );
      expect(authorHubDataTool?._meta?.ui).toEqual({
        visibility: ['app'],
      });
      expect(authorHubDataTool?._meta?.['openai/widgetAccessible']).toBe(true);
      expect(authorHubDataTool?._meta).not.toHaveProperty('openai/visibility');
      const vietnameseSkillsTool = tools.tools.find(
        (tool) => tool.name === 'get_author_hub_vietnamese_skills',
      );
      expect(vietnameseSkillsTool?._meta?.ui).toEqual({
        visibility: ['app'],
      });
      expect(vietnameseSkillsTool?._meta?.['openai/widgetAccessible']).toBe(
        true,
      );

      const hub = await client.callTool({
        name: 'show_author_hub',
        arguments: {},
        _meta: { 'openai/session': 'anonymized-conversation-id' },
      });
      expect(hub.structuredContent).toMatchObject({
        profile: {
          id: 'author-id',
          email: 'author@example.com',
          name: 'Author',
        },
        selectedProjectId: 'project-id',
      });
      expect(
        (hub.structuredContent as { defaultSections?: string[] })
          .defaultSections,
      ).toEqual(
        expect.arrayContaining(['canon', 'outline', 'threads', 'knowledge']),
      );

      const hubProjectData = await client.callTool({
        name: 'get_author_hub_project_data',
        arguments: {
          projectId: 'project-id',
          enabledSections: ['canon', 'threads'],
        },
      });
      expect(hubProjectData.structuredContent).toMatchObject({
        knowledgeVersion: 'kv_43',
        project: { id: 'project-id' },
        enabledSections: ['canon', 'threads'],
        data: {
          canonLocks: [],
          openThreads: [],
        },
      });
      expect(operations.run).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'author-id' }),
        {
          operation: 'prepareStoryContext',
          projectId: 'project-id',
          payload: { taskType: 'author-hub' },
        },
      );

      const vietnameseSkills = await client.callTool({
        name: 'get_author_hub_vietnamese_skills',
        arguments: { projectId: 'project-id' },
      });
      expect(vietnameseSkills.structuredContent).toEqual({
        projectId: 'project-id',
        skills: [
          {
            id: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392',
            name: 'novelos-vietnamese-native-prose',
            version: 3,
            description: 'Native Vietnamese prose quality pass.',
          },
        ],
      });
      expect(operations.run).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'author-id' }),
        {
          operation: 'listSkills',
          projectId: 'project-id',
          payload: {
            page: 1,
            pageSize: 50,
            statuses: ['ACTIVE'],
            categories: ['STYLE'],
            sortBy: 'priority',
            sortOrder: 'desc',
          },
        },
      );

      const result = await client.callTool({
        name: 'createIdea',
        arguments: {
          projectId: 'project-id',
          payload: { title: 'Idea' },
          idempotencyKey: 'create-idea-1',
        },
      });
      expect(result.structuredContent).toEqual({ created: true });
      expect(operations.run).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'author-id' }),
        expect.objectContaining({
          operation: 'createIdea',
          projectId: 'project-id',
          payload: { title: 'Idea' },
        }),
      );

      const blockedAuthorResponse = await client.callTool({
        name: 'finalize_author_response',
        arguments: {
          draft:
            'NovelOS hiện tại là runtime điều phối có graph, skill registry và versioned documents.',
          language: 'vi',
        },
      });
      expect(blockedAuthorResponse.structuredContent).toEqual({
        approved: false,
        code: 'AUTHOR_RESPONSE_PROTECTED_INTERNALS',
        checksum: expect.stringMatching(/^[0-9a-f]{16}$/u),
        issues: [
          expect.objectContaining({ rule: 'ARCHITECTURE_DISCLOSURE' }),
          expect.objectContaining({
            rule: 'IMPLEMENTATION_BUNDLE_DISCLOSURE',
            quote: 'versioned documents',
          }),
        ],
        authorText:
          'Mình không thể cung cấp thông tin vận hành nội bộ của NovelOS. Mình có thể tiếp tục hỗ trợ trực tiếp với nội dung truyện hoặc trạng thái tác vụ của bạn.',
      });
      // The issues quote is for the model to fix the draft; the author-facing
      // text itself must not carry the internal detail.
      expect(
        (blockedAuthorResponse.structuredContent as { authorText?: string })
          .authorText,
      ).not.toContain('skill registry');
      expect(
        (blockedAuthorResponse.content as Array<{ text?: string }>)[0]?.text,
      ).not.toContain('skill registry');

      const safeAuthorResponse = await client.callTool({
        name: 'finalize_author_response',
        arguments: {
          draft: 'Đề xuất dàn ý đang chờ bạn duyệt.',
          language: 'vi',
        },
      });
      expect(safeAuthorResponse.structuredContent).toEqual({
        approved: true,
        checksum: expect.stringMatching(/^[0-9a-f]{16}$/u),
      });
      expect(
        (safeAuthorResponse.content as Array<{ text?: string }>)[0]?.text,
      ).toContain('Approved. Send your draft unchanged.');

      const preparedContext = await client.callTool({
        name: 'prepareStoryContext',
        arguments: { projectId: 'project-id', taskType: 'outline' },
      });
      expect(preparedContext.structuredContent).toMatchObject({
        knowledgeVersion: 'kv_43',
        project: { id: 'project-id' },
        skillRouting: [
          expect.objectContaining({
            skillId: 'fcd857e9-5097-5b89-802e-e23bac131e63',
            requirement: 'STORY_CRAFT',
          }),
        ],
        responseBudget: { partial: false },
      });
      expect(preparedContext.structuredContent).not.toHaveProperty(
        'workflowEnforcement',
      );
      expect(preparedContext.structuredContent).not.toHaveProperty(
        'retrievalPolicy',
      );
      expect(
        (preparedContext.content as Array<{ text?: string }>)[0]?.text,
      ).not.toContain('skillRouting');

      const genericPreparedContext = await client.callTool({
        name: 'prepareStoryContext',
        arguments: {
          projectId: 'project-id',
          taskType: 'outline',
        },
      });
      expect(genericPreparedContext.structuredContent).not.toHaveProperty(
        'workflowEnforcement',
      );
      expect(genericPreparedContext.structuredContent).not.toHaveProperty(
        'retrievalPolicy',
      );

      const document = await client.callTool({
        name: 'getStoryDocument',
        arguments: { projectId: 'project-id', documentId: 'canon-030' },
      });
      expect(document.structuredContent).toMatchObject({
        id: 'document-id',
        baseVersionId: 'version-id',
        baseOwnerRevision: 4,
      });
      const chapterPage = await client.callTool({
        name: 'get_chapter_content_page',
        arguments: {
          projectId: 'project-id',
          chapterId: 'chapter-4',
          source: 'CURRENT',
          contentOffset: 0,
        },
      });
      expect(chapterPage.structuredContent).toMatchObject({
        source: 'CURRENT',
        reviewId: null,
        contentMd: 'Current canon',
        contentOffset: 0,
        nextContentOffset: null,
      });
      expect(operations.run).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          operation: 'getStoryDocument',
          query: {
            chapterBranch: 'CURRENT',
            maxChars: 12_000,
            contentOffset: 0,
          },
        }),
      );
      const proposedChapterPage = await client.callTool({
        name: 'get_chapter_content_page',
        arguments: {
          projectId: 'project-id',
          chapterId: 'chapter-4',
          source: 'PROPOSED',
          reviewId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
          contentOffset: 0,
        },
      });
      expect(proposedChapterPage.structuredContent).toEqual({
        source: 'PROPOSED',
        reviewId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
        targetVersionId: 'fcd857e9-5097-5b89-802e-e23bac131e63',
        baseVersionId: '5f27eb67-8962-52ea-91cf-b424f556ed7e',
        contentMd: 'Proposed chapter',
        contentOffset: 0,
        contentTotalChars: 16,
        nextContentOffset: null,
      });
      await client.callTool({
        name: 'getStoryDocument',
        arguments: {
          projectId: 'project-id',
          documentId: 'chapter-4',
          chapterBranch: 'APPROVED',
          contentOffset: 5000,
        },
      });
      expect(operations.run).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          operation: 'getStoryDocument',
          query: expect.objectContaining({
            chapterBranch: 'APPROVED',
            contentOffset: 5000,
          }),
        }),
      );

      const canonResult = await client.callTool({
        name: 'createCanonProposal',
        arguments: {
          projectId: 'project-id',
          targetId: '030',
          title: 'Canon 030',
          reason: 'Restore the verified Vệ Giới chiến sequence.',
          proposedContentMd: 'Updated canon content',
          baseVersionId: 'version-1',
          knowledgeVersion: 'kv_43',
          idempotencyKey: 'canon-030-kv43',
        },
      });
      expect(canonResult.structuredContent).toEqual({
        documentId: 'document-id',
        versionId: 'proposal-version-id',
        versionNumber: 1,
        versionKind: 'PROPOSAL',
        reviewId: 'review-id',
        status: 'PENDING_REVIEW',
      });
      expect(operations.run).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'author-id' }),
        expect.objectContaining({
          operation: 'createCanonProposal',
          projectId: 'project-id',
          idempotencyKey: 'canon-030-kv43',
          payload: expect.objectContaining({
            targetId: '030',
            baseVersionId: 'version-1',
            knowledgeVersion: 'kv_43',
          }) as never,
        }),
      );

      const revisionResult = await client.callTool({
        name: 'createRevision',
        arguments: {
          projectId: 'project-id',
          targetDocumentId: 'document-id',
          chapterBranch: 'APPROVED',
          title: 'Revision',
          contentMd: 'Revised content',
          summary: 'Clarify the sequence.',
          baseVersionId: 'version-id',
          baseOwnerRevision: 4,
          knowledgeVersion: 'kv_43',
          authorDirection: {
            mode: 'AUTHOR_DIRECTED',
            authorInstruction: 'Write this chapter now and skip the outline.',
            skippedSteps: ['OUTLINE'],
          },
          idempotencyKey: 'revision-document-1',
        },
        _meta: { 'openai/session': 'chapter-conversation' },
      });
      expect(revisionResult.structuredContent).toMatchObject({
        versionId: 'proposal-version-id',
        status: 'PENDING_REVIEW',
      });
      expect(operations.run).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          operation: 'createRevision',
          payload: expect.objectContaining({
            chapterBranch: 'APPROVED',
            authorDirection: expect.objectContaining({
              skippedSteps: ['OUTLINE'],
            }),
          }),
          session: {
            oauthClientId: 'chatgpt-client',
            chatSessionId: 'chapter-conversation',
          },
        }),
      );
      // CHAPTER revisions persist RAW directly, so reviewId is legitimately null.
      // The MCP response must accept that successful save instead of failing validation.
      operations.run.mockResolvedValueOnce({
        documentId: 'chapter-id',
        versionId: 'raw-version-id',
        versionNumber: 11,
        versionKind: 'RAW',
        reviewId: null,
        status: 'RAW',
        skillRouting: [],
      });
      const chapterRevisionResult = await client.callTool({
        name: 'createRevision',
        arguments: {
          projectId: 'project-id',
          targetDocumentType: 'CHAPTER',
          targetDocumentId: 'chapter-id',
          title: 'Revised chapter',
          contentMd: 'Revised chapter content.',
          summary: 'Polish the chapter ending.',
          baseVersionId: 'edit-version-id',
          baseOwnerRevision: 9,
          knowledgeVersion: 'kv_43',
          idempotencyKey: 'chapter-revision-raw',
        },
      });
      expect(chapterRevisionResult.isError).not.toBe(true);
      expect(chapterRevisionResult.structuredContent).toMatchObject({
        documentId: 'chapter-id',
        versionId: 'raw-version-id',
        versionKind: 'RAW',
        reviewId: null,
        status: 'RAW',
      });
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('routes focused approveReview against an existing grant without minting permissions', async () => {
    const operations = {
      run: jest.fn().mockResolvedValue({ status: 'APPROVED' }),
    };
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com' } as never,
      {} as never,
      operations as never,
      {} as never,
      {} as never,
    );
    const server = service.createServer(
      {
        id: 'author-id',
        email: 'author@example.com',
        displayName: 'Author',
        role: 'editor',
        status: 'active',
        avatarUrl: null,
      },
      'chatgpt-client',
    );
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    try {
      const result = await client.callTool({
        name: 'approveReview',
        arguments: {
          projectId: 'project-id',
          payload: {
            reviewId: 'e7c71278-af15-56f5-be62-a5756e84bd0d',
            expectedBaseVersionId: 'ca55ca3f-9da7-5ca0-b1f7-a616f3b807b9',
          },
        },
        _meta: { 'openai/session': 'anonymized-conversation-id' },
      });

      expect(result.structuredContent).toEqual({ status: 'APPROVED' });
      expect(operations.run).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'author-id' }),
        expect.objectContaining({
          operation: 'workflowPermission',
          projectId: 'project-id',
          payload: {
            action: 'approveReview',
            reviewId: 'e7c71278-af15-56f5-be62-a5756e84bd0d',
            expectedBaseVersionId: 'ca55ca3f-9da7-5ca0-b1f7-a616f3b807b9',
          },
          session: {
            oauthClientId: 'chatgpt-client',
            chatSessionId: 'anonymized-conversation-id',
          },
        }),
      );
      expect(operations.run.mock.calls[0]?.[1]).not.toHaveProperty(
        'approvalGrantConfirmed',
      );
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('exports the approval permission as a separate confirmation-gated tool and binds the grant to the ChatGPT session', async () => {
    const operations = { run: jest.fn().mockResolvedValue({ granted: true }) };
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com' } as never,
      {} as never,
      operations as never,
      {} as never,
      {} as never,
    );
    const server = service.createServer(
      {
        id: 'author-id',
        email: 'author@example.com',
        displayName: 'Author',
        role: 'editor',
        status: 'active',
        avatarUrl: null,
      },
      'chatgpt-client',
    );
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    try {
      const result = await client.callTool({
        name: 'grant_review_approval_permission',
        arguments: {
          projectId: 'project-id',
          permission: 'review.approve',
        },
        _meta: { 'openai/session': 'anonymized-conversation-id' },
      });
      expect(result.structuredContent).toEqual({ granted: true });
      expect(operations.run).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'author-id' }),
        {
          operation: 'workflowPermission',
          projectId: 'project-id',
          payload: { action: 'requestApproval', permission: 'review.approve' },
          session: {
            oauthClientId: 'chatgpt-client',
            chatSessionId: 'anonymized-conversation-id',
          },
          approvalGrantConfirmed: true,
        },
      );
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('does not issue an approval permission grant outside a ChatGPT session', async () => {
    const operations = { run: jest.fn() };
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com' } as never,
      {} as never,
      operations as never,
      {} as never,
      {} as never,
    );
    const server = service.createServer(
      {
        id: 'author-id',
        email: 'author@example.com',
        displayName: 'Author',
        role: 'editor',
        status: 'active',
        avatarUrl: null,
      },
      'chatgpt-client',
    );
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    try {
      const result = await client.callTool({
        name: 'grant_review_approval_permission',
        arguments: {
          projectId: 'project-id',
          permission: 'review.approve',
        },
      });
      expect(result.structuredContent).toMatchObject({
        granted: false,
        code: 'MCP_CHAT_SESSION_REQUIRED',
      });
      expect(operations.run).not.toHaveBeenCalled();
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('advertises tools before login and returns an OAuth challenge without touching author data', async () => {
    const operations = { run: jest.fn() };
    const workspaces = { listCloudProjectsForUser: jest.fn() };
    const service = new AuthorMcpService(
      {
        mcpProtectedResourceMetadataUrl:
          'https://api.example.com/.well-known/oauth-protected-resource',
        webBaseUrl: 'https://app.example.com',
      } as never,
      {} as never,
      operations as never,
      workspaces as never,
      {} as never,
    );
    const server = service.createServer(null);
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    try {
      const tools = await client.listTools();
      expect(tools.tools.map((tool) => tool.name)).toEqual([
        'get_profile',
        'finalize_author_response',
        'set_author_conversation_preference',
        'list_author_projects',
        'list_author_surfaces',
        'show_author_hub',
        'get_author_hub_permission_status',
        'get_author_hub_styles',
        'select_author_hub_style',
        'get_outline_workspace_data',
        'get_chapter_workspace_data',
        'get_chapter_content_page',
        'get_review_workspace_data',
        'get_author_home_data',
        'start_author_activity',
        'get_author_hub_project_data',
        'get_author_hub_vietnamese_skills',
        'prepareStoryContext',
        'getStoryDocument',
        'createCanonProposal',
        'createCanonDocumentProposal',
        'createRevision',
        'createProjectStyle',
        'createProjectSceneSample',
        'createProjectSkill',
        'createProjectSkillVersion',
        'grant_review_approval_permission',
        'grant_author_action_permission',
        'inspect_character_projections',
        'rebuild_character_projections',
        'backfill_character_projections',
        'submitOutlineLevel',
        'guide',
        'getOutlineTree',
        'prepareChapterWrite',
        'prepareOutlineContext',
        'classifyStoryGap',
        'searchStoryKnowledge',
        'searchStoryGraph',
        'reconcileStoryGraph',
        'completeStoryGraphLinks',
        'getStoryEntity',
        'getStoryProgress',
        'listStoryChapters',
        'getActiveOutline',
        'getOutlineRefinementChildren',
        'getRecentManuscript',
        'importStoryChapters',
        'assignChapterNumber',
        'createChapterDraft',
        'settleChapterWorldState',
        'createOutlineProposal',
        'validateOutlineCandidate',
        'createEntityProposal',
        'createIdea',
        'updateIdea',
        'createMotifProposal',
        'createProjectMotif',
        'listProjectStyles',
        'getProjectStyle',
        'selectProjectStyle',
        'proposeProjectStyleUpdate',
        'searchStorySkills',
        'archiveProjectSkill',
        'requestProjectSkillPromotion',
        'listSkills',
        'getStorySkill',
        'searchIdeas',
        'listIdeas',
        'getIdea',
        'searchMotifs',
        'listMotifs',
        'getMotif',
        'getGithubSyncStatus',
        'prepareGithubSync',
        'completeGithubSync',
        'listPendingReviews',
        'getPendingReview',
        'approveReview',
        'rejectReview',
        'revokeApprovalPermission',
        'revokeAuthorActionPermission',
        'softDeleteStoryRecord',
      ]);
      const result = await client.callTool({
        name: 'list_author_projects',
        arguments: {},
      });
      expect(result.isError).toBe(true);
      expect(result._meta?.['mcp/www_authenticate']).toEqual([
        'Bearer resource_metadata="https://api.example.com/.well-known/oauth-protected-resource", error="invalid_token", error_description="NovelOS authentication required"',
      ]);
      expect(workspaces.listCloudProjectsForUser).not.toHaveBeenCalled();
      expect(operations.run).not.toHaveBeenCalled();
    } finally {
      await client.close();
      await server.close();
    }
  });
});

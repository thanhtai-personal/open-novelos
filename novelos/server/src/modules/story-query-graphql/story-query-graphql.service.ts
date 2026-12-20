import { Injectable, Optional } from '@nestjs/common';
import { execute } from 'graphql';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryGraphReadDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-graph-read.data-access';
import { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';
import { projectVerifiedWorldState } from '@server/root/modules/story-query-graphql/story-query-graphql-world-state.policy';
import {
  StoryRecordsDataAccess,
  documentProposalOwnerRevision,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { WorkspaceRecordBrowseDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-record-browse.data-access';
import { formatKnowledgeVersion } from '@server/root/modules/story-workflow/knowledge-version.util';
import { chapterNumber } from '@server/root/modules/story-workflow/story-context-content.util';
import { canUseGraphqlRead } from '@server/root/modules/story-query-graphql/story-query-graphql.config';
import {
  assertGraphqlReadQuery,
  type StoryGraphqlQueryInput,
} from '@server/root/modules/story-query-graphql/story-query-graphql-query-policy';
import { graphqlReadSchema } from '@server/root/modules/story-query-graphql/story-query-graphql.schema';
import {
  decodeStoryChapterCursor,
  encodeStoryChapterCursor,
} from '@server/root/modules/story-query-graphql/story-query-graphql.cursor';
import {
  decodeGraphQueryCursor,
  encodeGraphQueryCursor,
  type GraphQueryCursorScope,
} from '@server/root/modules/story-query-graphql/story-query-graphql.graph-cursor';

@Injectable()
export class StoryQueryGraphqlService {
  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly browse: WorkspaceRecordBrowseDataAccess,
    private readonly graph: StoryGraphReadDataAccess,
    private readonly records: StoryRecordsDataAccess,
    private readonly worldStateService?: StoryWorldStateService,
    @Optional() private readonly workspace?: WorkspaceSyncService,
  ) {}

  async execute(
    input: StoryGraphqlQueryInput & { user: AuthUser; projectId: string },
  ) {
    if (!canUseGraphqlRead(input.user))
      throw new Error('GRAPHQL_READ_DISABLED');
    const checked = assertGraphqlReadQuery(input);
    const project = await this.projects.resolveForUser(
      input.user.id,
      input.projectId,
      false,
    );
    const knowledgeVersion = formatKnowledgeVersion(
      project.active_knowledge_version,
    );
    const graphSearchUncached = async (
      kind: GraphQueryCursorScope['kind'],
      {
        query,
        first = 5,
        after = null,
      }: { query: string; first?: number; after?: string | null },
    ) => {
      if (!query.trim() || query.length > 1000)
        throw new Error('GRAPHQL_QUERY_NOT_ALLOWED');
      const scope: GraphQueryCursorScope = {
        projectId: project.id,
        knowledgeVersion,
        query: query.trim(),
        kind,
      };
      const cursor = decodeGraphQueryCursor(scope, after);
      const page = await this.graph.searchActiveNodes(project.id, {
        query: scope.query,
        page: cursor.page,
        pageSize: first,
        ...(kind === 'canon'
          ? { kinds: ['canon'] }
          : kind === 'entities'
            ? { kinds: ['entity', 'character'] }
            : {}),
      });
      if (cursor.snapshotId && cursor.snapshotId !== page.graphSnapshotId)
        throw new Error('GRAPHQL_CURSOR_INVALID_OR_STALE');
      // An out-of-date graph must not be mistaken for current canon evidence.
      const source = page.sourceKnowledgeVersion;
      const graphStale =
        Boolean(page.graphSnapshotId) &&
        (source === null ||
          (source !== knowledgeVersion &&
            source !== String(project.active_knowledge_version)));
      const status = graphStale ? 'GRAPH_STALE' : page.searchStatus;
      const nodes = graphStale
        ? []
        : page.items.map((node) => ({
            id: node.id,
            label: node.label,
            kind: node.kind,
            subtype: node.subtype,
            status: node.status,
            stableId: node.stableId,
            sourcePath: node.provenance.sourcePath,
            contentVersionId: node.contentVersionId,
          }));
      return {
        nodes,
        graphSnapshotId: page.graphSnapshotId,
        sourceKnowledgeVersion: source,
        searchStatus: status,
        pageInfo: {
          hasNextPage: !graphStale && page.pagination.hasNext,
          endCursor:
            !graphStale && page.pagination.hasNext && page.graphSnapshotId
              ? encodeGraphQueryCursor(
                  scope,
                  page.graphSnapshotId,
                  cursor.page + 1,
                )
              : null,
        },
      };
    };
    const graphReads = new Map<
      string,
      ReturnType<typeof graphSearchUncached>
    >();
    const graphSearch = (
      kind: GraphQueryCursorScope['kind'],
      args: { query: string; first?: number; after?: string | null },
    ) => {
      const key = JSON.stringify([
        kind,
        args.query.trim(),
        args.first ?? 5,
        args.after ?? null,
      ]);
      let reading = graphReads.get(key);
      if (!reading) {
        reading = graphSearchUncached(kind, args);
        graphReads.set(key, reading);
      }
      return reading;
    };
    const resolveDocument = async ({
      id,
      branch = 'CURRENT',
    }: {
      id: string;
      branch?: 'CURRENT' | 'APPROVED';
    }) => {
      const current =
        branch === 'CURRENT'
          ? await this.records.getCreativeChapter(project.id, id, false)
          : null;
      const approved =
        branch === 'APPROVED'
          ? await this.records.getDocument(
              project.id,
              id,
              false,
              false,
              'APPROVED',
            )
          : null;
      const selected = current ?? approved;
      if (!selected || selected.document.document_type !== 'CHAPTER')
        return null;
      const { document, version } = selected;
      if (
        branch === 'APPROVED' &&
        (document.current_approved_version_id !== version.id ||
          version.version_kind !== 'APPROVED' ||
          version.status !== 'APPROVED')
      )
        return null;
      const sourceBranch = current?.source.branch ?? 'APPROVED';
      const provisional = current?.source.provisional ?? true;
      const number = chapterNumber(document.metadata_json);
      const readExcerpt = async ({
        offset,
        maxChars,
      }: {
        offset: number;
        maxChars: number;
      }) => {
        const page = await this.records.readDocumentPage(
          project.id,
          version.id,
          'MARKDOWN',
          offset,
          maxChars,
        );
        const expected = documentProposalOwnerRevision(document, version.id);
        if (page.versionId !== version.id || page.ownerRevision !== expected)
          throw new Error('GRAPHQL_RECORD_CHANGED');
        // Some manuscript pages contain author-only context. Never return
        // raw pages that require visibility filtering in this new channel.
        if (page.requiresVisibilityFiltering)
          throw new Error('GRAPHQL_CONTENT_REQUIRES_FILTERING');
        if (branch === 'CURRENT') {
          const fresh = await this.records.getCreativeChapter(
            project.id,
            document.id,
            false,
          );
          if (
            !fresh ||
            fresh.source.versionId !== version.id ||
            fresh.version.updated_at !== version.updated_at
          )
            throw new Error('GRAPHQL_RECORD_CHANGED');
        } else {
          const fresh = await this.records.getDocument(
            project.id,
            document.id,
            false,
            false,
            'APPROVED',
          );
          if (
            !fresh ||
            fresh.document.current_approved_version_id !== version.id ||
            fresh.version.id !== version.id
          )
            throw new Error('GRAPHQL_RECORD_CHANGED');
        }
        const text = page.contentPage ?? '';
        if (text.length > maxChars)
          throw new Error('GRAPHQL_RESPONSE_TOO_LARGE');
        return {
          text,
          offset,
          nextOffset: page.nextOffset ?? null,
          truncated: page.nextOffset !== null && page.nextOffset !== undefined,
        };
      };
      const excerptPages = new Map<string, ReturnType<typeof readExcerpt>>();
      return {
        id: document.id,
        title: document.title,
        documentType: document.document_type,
        versionId: version.id,
        versionKind: version.version_kind,
        status: version.status,
        chapterNumber: number > 0 ? number : null,
        sourceBranch,
        provisional,
        activePublic: branch === 'CURRENT' && sourceBranch === 'PUBLIC',
        excerpt: ({
          offset = 0,
          maxChars = 1500,
        }: {
          offset?: number;
          maxChars?: number;
        }) => {
          const key = JSON.stringify([offset, maxChars]);
          let reading = excerptPages.get(key);
          if (!reading) {
            reading = readExcerpt({ offset, maxChars });
            excerptPages.set(key, reading);
          }
          return reading;
        },
      };
    };
    const documents = new Map<string, ReturnType<typeof resolveDocument>>();
    const document = (args: {
      id: string;
      branch?: 'CURRENT' | 'APPROVED';
    }) => {
      const key = JSON.stringify([args.id, args.branch ?? 'CURRENT']);
      let reading = documents.get(key);
      if (!reading) {
        reading = resolveDocument(args);
        documents.set(key, reading);
      }
      return reading;
    };

    // A cache exists for one authorized GraphQL operation only; never share
    // results across users, projects, knowledge revisions or MCP requests.
    const chaptersUncached = async ({
      first = 10,
      after = null,
      sort = 'ASC',
    }: {
      first?: number;
      after?: string | null;
      sort?: 'ASC' | 'DESC';
    }) => {
      const scope = { projectId: project.id, knowledgeVersion, sort };
      const cursor = decodeStoryChapterCursor(scope, after);
      const page = await this.browse.list({
        projectId: project.id,
        recordType: 'DOCUMENT',
        subtype: 'CHAPTER',
        limit: first,
        cursor,
        sort: sort === 'DESC' ? 'chapter-desc' : 'chapter-asc',
      });
      return {
        edges: page.items.map((item) => ({
          cursor: encodeStoryChapterCursor(
            scope,
            `${item.chapterNumber === null ? 'x' : item.chapterNumber}:${item.syncId}`,
          ),
          node: {
            id: item.syncId,
            chapterNumber: item.chapterNumber,
            title: item.title,
            sourcePath: item.sourceRef,
          },
        })),
        pageInfo: {
          hasNextPage: page.nextCursor !== null,
          endCursor: page.nextCursor
            ? encodeStoryChapterCursor(scope, page.nextCursor)
            : null,
        },
      };
    };
    const chapterPages = new Map<string, ReturnType<typeof chaptersUncached>>();
    const chapters = (args: Parameters<typeof chaptersUncached>[0]) => {
      const key = JSON.stringify([
        args.first ?? 10,
        args.after ?? null,
        args.sort ?? 'ASC',
      ]);
      let reading = chapterPages.get(key);
      if (!reading) {
        reading = chaptersUncached(args);
        chapterPages.set(key, reading);
      }
      return reading;
    };
    const story = {
      knowledgeVersion,
      document,
      chapters,
      canon: (args: { query: string; first?: number; after?: string | null }) =>
        graphSearch('canon', args),
      entities: (args: {
        query: string;
        first?: number;
        after?: string | null;
      }) => graphSearch('entities', args),
      storyGraph: (args: {
        query: string;
        first?: number;
        after?: string | null;
      }) => graphSearch('graph', args),
      characterProjections: async ({
        chapterNumber,
      }: {
        chapterNumber: number;
      }) => {
        if (!this.workspace) throw new Error('GRAPHQL_PROJECTIONS_UNAVAILABLE');
        // Reuse the same authorized Cloud timeline detail read as MCP inspect;
        // never derive a second character state from Graph search metadata.
        // Projections also materialize as ACTIVE Story Graph nodes (kind
        // character-projection) from this same checkpoint, but their state is
        // still read here, never from Graph metadata.
        const detail = await this.workspace.chapterTimelineDetailForUser(
          input.user.id,
          project.id,
          chapterNumber,
        );
        const point = detail.point;
        if (!point)
          return {
            chapterNumber,
            chapterId: null,
            chapterVersionId: null,
            projectionStatus: 'missing',
            sourceStatus: 'missing',
            isCurrent: false,
            materialization: 'TIMELINE_DERIVED',
            projections: [],
            unresolvedCharacters: [],
            unresolvedCorrections: [],
          };
        // Fail closed if the selected creative CURRENT source differs from the
        // timeline version (e.g. during an EDIT write). This also catches any
        // future drift between the two source-selection policies.
        const creative = await this.records.getCreativeChapter(
          project.id,
          point.chapterId,
          false,
        );
        const versionMatches = creative?.version.id === point.chapterVersionId;
        return {
          chapterNumber,
          chapterId: point.chapterId,
          chapterVersionId: point.chapterVersionId,
          projectionStatus: versionMatches ? point.projectionStatus : 'stale',
          sourceStatus: versionMatches
            ? point.sourceStatus
            : 'SOURCE_VERSION_MISMATCH',
          isCurrent: Boolean(versionMatches && point.isCurrent),
          materialization: 'TIMELINE_DERIVED',
          projections: versionMatches
            ? point.projections.map((projection) => ({
                id: projection.id,
                characterId: projection.characterId,
                characterSourcePath: projection.characterSourcePath ?? null,
                name: projection.name ?? null,
                chapterVersionId:
                  projection.chapterVersionId ?? point.chapterVersionId,
                reviewStatus: projection.reviewStatus ?? null,
                relevance: projection.relevance ?? null,
                stale:
                  projection.stale === true ||
                  point.projectionStatus !== 'current',
                stateAfterChapterJson: JSON.stringify(
                  projection.stateAfterChapter ?? {},
                ),
                evidence: (projection.evidence ?? []).map((entry) => ({
                  sourceRef: entry.sourceRef ?? null,
                  excerptOrRange: entry.excerptOrRange ?? null,
                  sourceHash: entry.sourceHash ?? null,
                  chapterVersionId: entry.chapterVersionId ?? null,
                })),
              }))
            : [],
          unresolvedCharacters: point.unresolvedCharacters,
          unresolvedCorrections: point.unresolvedCorrections,
        };
      },
      worldState: async ({ chapterNumber }: { chapterNumber: number }) => {
        // No predecessor to inspect for the first chapter.
        if (chapterNumber === 1)
          return projectVerifiedWorldState({}, chapterNumber);
        if (!this.worldStateService)
          throw new Error('GRAPHQL_WORLD_STATE_UNAVAILABLE');
        // An existing evidence-verified read, not an unchecked checkpoint or
        // a second, parallel projection. This intentionally remains costly.
        const progress = await this.worldStateService.convergence(
          project.id,
          undefined,
          chapterNumber,
        );
        return projectVerifiedWorldState(progress, chapterNumber);
      },
    };
    let deadline: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        execute({
          schema: graphqlReadSchema,
          document: checked.document,
          variableValues: checked.variables,
          operationName: input.operationName,
          rootValue: { story },
        }),
        new Promise<never>((_resolve, reject) => {
          deadline = setTimeout(
            () => reject(new Error('GRAPHQL_READ_TIMEOUT')),
            4000,
          );
        }),
      ]);
      if (result.errors?.length) {
        const code = result.errors[0].originalError?.message;
        if (
          code === 'GRAPHQL_CURSOR_INVALID_OR_STALE' ||
          code === 'GRAPHQL_QUERY_NOT_ALLOWED'
        )
          throw new Error(code);
        throw new Error('GRAPHQL_QUERY_FAILED');
      }
      const bytes = Buffer.byteLength(JSON.stringify(result.data), 'utf8');
      if (bytes > 24576) throw new Error('GRAPHQL_RESPONSE_TOO_LARGE');
      return {
        data: result.data,
        meta: {
          projectId: project.id,
          knowledgeVersion,
          responseBytes: bytes,
          partial: false,
        },
      };
    } finally {
      if (deadline) clearTimeout(deadline);
    }
  }
}

import { buildSchema } from 'graphql';

/** Closed schema: expose new fields only after scope and version-authority tests. */
export const graphqlReadSchema = buildSchema(`
  schema { query: Query }
  type Query { story: StoryRead! }
  type StoryRead {
    knowledgeVersion: String!
    chapters(first: Int = 10, after: String, sort: ChapterOrder = ASC): ChapterConnection!
    document(id: ID!, branch: DocumentReadBranch = CURRENT): StoryDocument
    canon(query: String!, first: Int = 5, after: String): GraphSearch!
    entities(query: String!, first: Int = 5, after: String): GraphSearch!
    storyGraph(query: String!, first: Int = 8, after: String): GraphSearch!
    worldState(chapterNumber: Int!): WorldStateRead!
    characterProjections(chapterNumber: Int!): CharacterProjectionRead!
  }
  enum ChapterOrder { ASC DESC }
  enum DocumentReadBranch { CURRENT APPROVED }
  type WorldStateRead {
    chapterNumber: Int!
    status: String!
    settledThroughChapter: Int!
    source: String!
    warnings: [String!]!
  }
  type CharacterProjectionRead {
    chapterNumber: Int!
    chapterId: ID
    chapterVersionId: ID
    projectionStatus: String!
    sourceStatus: String!
    isCurrent: Boolean!
    materialization: String!
    projections: [CharacterProjection!]!
    unresolvedCharacters: [String!]!
    unresolvedCorrections: [String!]!
  }
  type CharacterProjection {
    id: ID!
    characterId: ID!
    characterSourcePath: String
    name: String
    chapterVersionId: ID
    reviewStatus: String
    relevance: String
    stale: Boolean!
    stateAfterChapterJson: String!
    evidence: [CharacterProjectionEvidence!]!
  }
  type CharacterProjectionEvidence {
    sourceRef: String
    excerptOrRange: String
    sourceHash: String
    chapterVersionId: ID
  }
  type StoryDocument {
    id: ID!
    title: String!
    documentType: String!
    versionId: ID!
    versionKind: String!
    status: String!
    chapterNumber: Int
    sourceBranch: String!
    provisional: Boolean!
    activePublic: Boolean!
    excerpt(offset: Int = 0, maxChars: Int = 1500): ContentSlice!
  }
  type ContentSlice { text: String! offset: Int! nextOffset: Int truncated: Boolean! }
  type PageInfo { hasNextPage: Boolean! endCursor: String }
  type ChapterConnection { edges: [ChapterEdge!]! pageInfo: PageInfo! }
  type ChapterEdge { cursor: String! node: ChapterSummary! }
  type ChapterSummary {
    id: ID!
    chapterNumber: Int
    title: String!
    sourcePath: String
  }
  type GraphSearch {
    nodes: [GraphNodeSummary!]!
    pageInfo: PageInfo!
    graphSnapshotId: ID
    sourceKnowledgeVersion: String
    searchStatus: String!
  }
  type GraphNodeSummary {
    id: ID!
    label: String!
    kind: String!
    subtype: String!
    status: String!
    stableId: String
    sourcePath: String
    contentVersionId: ID
  }
`);

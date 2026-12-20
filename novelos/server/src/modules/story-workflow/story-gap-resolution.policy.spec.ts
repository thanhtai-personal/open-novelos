import { classifyStoryGap } from '@server/root/modules/story-workflow/story-gap-resolution.policy';

describe('classifyStoryGap', () => {
  it('recommends exact owner reads before asking the author', () => {
    expect(
      classifyStoryGap({
        query: 'Đại Tế Thiên Nam',
        missingItems: ['Đại Tế Thiên Nam'],
        candidateSources: [
          { kind: 'DOCUMENT', id: 'owner-doc', sourcePath: 'canon/events.md' },
        ],
      }),
    ).toEqual(
      expect.objectContaining({
        type: 'RETRIEVABLE_GAP',
        canAutoRetrieve: true,
        requiresAuthorChoice: false,
        suggestedQuestion: null,
        suggestedOperations: [
          { type: 'getStoryDocument', documentId: 'owner-doc' },
        ],
      }),
    );
  });

  it('marks stale owners for reload and dependent-work rebuild', () => {
    expect(
      classifyStoryGap({
        query: 'founding event',
        missingItems: ['founding event'],
        staleSources: [{ kind: 'ENTITY', id: 'owner-entity' }],
      }),
    ).toEqual(
      expect.objectContaining({
        type: 'STALE_SOURCE_GAP',
        canAutoRetrieve: true,
        requiresAuthorChoice: false,
        suggestedOperations: [
          { type: 'getStoryEntity', entityId: 'owner-entity' },
        ],
      }),
    );
  });

  it('asks the author to resolve canon conflicts without choosing an owner', () => {
    const result = classifyStoryGap({
      query: 'succession event',
      missingItems: ['succession event'],
      conflicts: [
        { id: 'owner-a', label: 'Chronicle A' },
        { id: 'owner-b', label: 'Chronicle B' },
      ],
    });

    expect(result).toEqual(
      expect.objectContaining({
        type: 'CONFLICT_GAP',
        canAutoRetrieve: false,
        requiresAuthorChoice: true,
        suggestedOperations: [],
      }),
    );
    expect(result.suggestedQuestion).toContain('Chronicle A');
    expect(result.suggestedQuestion).toContain('Chronicle B');
  });

  it('does not classify absent canon until retrieval search has completed', () => {
    const result = classifyStoryGap({
      query: 'unowned event',
      missingItems: ['unowned event'],
      searchCompleted: false,
      suitableOwnerFound: false,
    });

    expect(result).toEqual(
      expect.objectContaining({
        type: 'RETRIEVABLE_GAP',
        canAutoRetrieve: true,
        requiresAuthorChoice: false,
        suggestedOperations: [
          { type: 'searchStoryKnowledge', query: 'unowned event' },
        ],
      }),
    );
  });

  it('offers a reviewable canon proposal only after search confirms no current owner', () => {
    const result = classifyStoryGap({
      query: 'unowned event',
      missingItems: ['unowned event'],
      searchCompleted: true,
      suitableOwnerFound: false,
    });

    expect(result).toEqual(
      expect.objectContaining({
        type: 'NEW_CANON_GAP',
        canAutoRetrieve: false,
        requiresAuthorChoice: true,
        suggestedOperations: [
          {
            type: 'createCanonDocumentProposal',
            missingItems: ['unowned event'],
          },
        ],
      }),
    );
    expect(result.suggestedQuestion).toContain('review');
  });

  it('uses only the supplied narrow question for author-intent gaps', () => {
    expect(
      classifyStoryGap({
        query: 'opening arc',
        missingItems: ['protagonist motive'],
        authorIntentQuestion:
          'Does the protagonist seek status or safety here?',
      }),
    ).toEqual(
      expect.objectContaining({
        type: 'AUTHOR_INTENT_GAP',
        canAutoRetrieve: false,
        requiresAuthorChoice: true,
        suggestedQuestion: 'Does the protagonist seek status or safety here?',
        suggestedOperations: [],
      }),
    );
  });
});

import { Injectable } from '@nestjs/common';
import { ReviewChapterConceptBankDto } from '@server/root/modules/story-workflow/dto/review-chapter-concept-bank.dto';
import {
  documentProposalOwnerRevision,
  StoryRecordsDataAccess,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { StoryContextService } from '@server/root/modules/story-workflow/story-context.service';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';

const NON_OWNER_DOCUMENT_TYPES = new Set([
  'CHAPTER',
  'STYLE_GUIDE',
  'PROMPT_RULE',
  'ARC_OUTLINE',
  'CHAPTER_OUTLINE',
  'CHAPTER_LIST_READY',
]);

const CONCEPT_BANK_TITLE =
  /(?:concept|glossary|vocabulary|khái\s*niệm|từ\s*vựng|thuật\s*ngữ)/iu;

@Injectable()
export class ChapterConceptBankService {
  constructor(
    private readonly records: StoryRecordsDataAccess,
    private readonly context: StoryContextService,
  ) {}

  async review(projectId: string, dto: ReviewChapterConceptBankDto) {
    const chapter = await this.records.getDocument(projectId, dto.chapterId);
    if (
      !chapter ||
      chapter.document.document_type !== 'CHAPTER' ||
      !['APPROVED', 'PUBLISHED'].includes(chapter.version.status) ||
      chapter.version.version_kind !== 'APPROVED' ||
      chapter.document.current_approved_version_id !== chapter.version.id
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Concept-bank review requires a current approved chapter.',
      );
    }

    const documents = await this.records.listActiveDocuments(projectId);
    const conceptBanks = documents
      .filter(
        ({ document, version }) =>
          document.document_type === 'STYLE_GUIDE' &&
          version.status === 'APPROVED',
      )
      .filter(({ document, version }) =>
        this.isConceptBank(
          document.title,
          document.metadata_json,
          version.content_md,
        ),
      )
      .sort(
        (left, right) => this.bankPriority(right) - this.bankPriority(left),
      );

    const conceptBank = dto.conceptBankId
      ? conceptBanks.find(({ document }) => document.id === dto.conceptBankId)
      : conceptBanks[0];

    if (dto.conceptBankId && !conceptBank) {
      throw storyError(
        'VALIDATION_ERROR',
        'Selected conceptBankId is not an approved concept-bank STYLE_GUIDE.',
        { conceptBankId: dto.conceptBankId },
      );
    }

    const candidates = this.uniqueCandidates(dto.candidates);
    const reviewed = await Promise.all(
      candidates.map(async (term) => {
        const search = await this.context.search(projectId, {
          query: term,
          limit: 10,
        });
        const rows = Array.isArray(search.results) ? search.results : [];
        const ownerCandidates = rows
          .filter(
            (row) =>
              ['APPROVED', 'PUBLISHED'].includes(row.status) &&
              (row.kind === 'ENTITY' ||
                (row.kind === 'DOCUMENT' &&
                  !NON_OWNER_DOCUMENT_TYPES.has(row.type))),
          )
          .slice(0, 6)
          .map((row) => ({
            kind: row.kind,
            id: row.id,
            type: row.type,
            title: row.title,
            sourcePath: row.sourcePath,
            status: row.status,
            authority: row.authority,
            excerpt: row.excerpt,
          }));

        const styleGuideMatches = rows
          .filter(
            (row) =>
              row.kind === 'DOCUMENT' &&
              row.type === 'STYLE_GUIDE' &&
              row.status === 'APPROVED',
          )
          .slice(0, 4)
          .map((row) => ({
            id: row.id,
            title: row.title,
            sourcePath: row.sourcePath,
            excerpt: row.excerpt,
          }));

        const alreadyIndexed = conceptBank
          ? this.bankHasTerm(conceptBank.version.content_md, term)
          : styleGuideMatches.length > 0;

        return {
          term,
          chapterExcerpt: this.focusedExcerpt(chapter.version.content_md, term),
          alreadyIndexed,
          disposition: alreadyIndexed
            ? 'SKIP_DUPLICATE'
            : ownerCandidates.length
              ? 'VERIFY_OWNER'
              : 'NEEDS_OWNER',
          ownerCandidates,
          styleGuideMatches,
        };
      }),
    );

    return {
      chapter: {
        id: chapter.document.id,
        title: chapter.document.title,
        status: chapter.version.status,
        versionId: chapter.version.id,
        baseOwnerRevision: documentProposalOwnerRevision(
          chapter.document,
          chapter.version.id,
        ),
      },
      conceptBank: conceptBank
        ? {
            id: conceptBank.document.id,
            title: conceptBank.document.title,
            status: conceptBank.version.status,
            versionId: conceptBank.version.id,
            baseOwnerRevision: documentProposalOwnerRevision(
              conceptBank.document,
              conceptBank.version.id,
            ),
          }
        : null,
      conceptBankAlternatives: conceptBanks
        .slice(0, 5)
        .map(({ document, version }) => ({
          id: document.id,
          title: document.title,
          versionId: version.id,
        })),
      candidates: reviewed,
      policy: {
        indexIsNotOwner: true,
        exactOwnerReadRequiredBeforeStyleGuideRevision: true,
        proseOccurrenceAloneIsInsufficient: true,
        unresolvedConceptsMustNotBeAddedToStyleGuide: true,
        newCanonFactsRequireTheirOwnOwnerProposal: true,
        batchQualifiedEntriesIntoOneStyleGuideRevisionPerChapter: true,
      },
      nextAction: conceptBank
        ? 'READ_EXACT_OWNER_CANDIDATES_THEN_REVISE_STYLE_GUIDE_IF_CONFIRMED'
        : 'SELECT_OR_CREATE_A_NON_OWNER_STYLE_GUIDE_CONCEPT_BANK',
    };
  }

  private uniqueCandidates(values: string[]): string[] {
    const unique = new Map<string, string>();
    for (const value of values) {
      const term = value.trim().replace(/\s+/gu, ' ');
      if (!term) continue;
      const key = term.normalize('NFC').toLocaleLowerCase('vi-VN');
      if (!unique.has(key)) unique.set(key, term);
    }
    return [...unique.values()];
  }

  private isConceptBank(
    title: string,
    metadata: Record<string, unknown> | null,
    content: string,
  ): boolean {
    if (metadata?.conceptBank === true) return true;
    const retrievalIndex = /retrieval\s+index/iu.test(content);
    return retrievalIndex && CONCEPT_BANK_TITLE.test(title);
  }

  private bankPriority(row: {
    document: {
      title: string;
      metadata_json: Record<string, unknown> | null;
    };
    version: { content_md: string };
  }): number {
    return (
      Number(row.document.metadata_json?.conceptBank === true) * 4 +
      Number(CONCEPT_BANK_TITLE.test(row.document.title)) * 2 +
      Number(/retrieval\s+index/iu.test(row.version.content_md))
    );
  }

  private bankHasTerm(content: string, term: string): boolean {
    const normalizedTerm = this.normalizeText(term);
    const headingMatch = content
      .split('\n')
      .filter((line) => /^#{2,6}\s+/u.test(line))
      .map((line) => this.normalizeText(line.replace(/^#{2,6}\s+/u, '')))
      .some((heading) => heading === normalizedTerm);
    if (headingMatch) return true;

    return content
      .split(String.fromCharCode(96))
      .filter((_, index) => index % 2 === 1)
      .map((value) => this.normalizeText(value))
      .includes(normalizedTerm);
  }

  private focusedExcerpt(content: string, term: string): string | null {
    const haystack = content.toLocaleLowerCase('vi-VN');
    const needle = term.toLocaleLowerCase('vi-VN');
    const index = haystack.indexOf(needle);
    if (index < 0) return null;
    const start = Math.max(0, index - 220);
    const end = Math.min(content.length, index + term.length + 220);
    return content.slice(start, end).trim();
  }

  private normalizeText(value: string): string {
    return value
      .normalize('NFC')
      .replace(/\s+/gu, ' ')
      .trim()
      .toLocaleLowerCase('vi-VN');
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const INTERNAL_DOCUMENTS = [
  {
    id: 'creative-workflow',
    title: 'Flow sáng tác hiện tại của NovelOS',
    titleEn: 'Current NovelOS creative workflow',
    fileName: 'NOVEL_OS_CREATIVE_WORKFLOW.md',
  },
  {
    id: 'core-concepts',
    title: 'Core concepts của NovelOS',
    titleEn: 'NovelOS core concepts',
    fileName: 'NOVEL_OS_CORE_CONCEPTS.md',
  },
] as const;

@Injectable()
export class AdminInternalDocsService {
  listDocumentSummaries() {
    return {
      documents: INTERNAL_DOCUMENTS.map(({ id, title, titleEn }) => ({
        id,
        title,
        titleEn,
      })),
    };
  }

  async getDocument(id: string) {
    const document = INTERNAL_DOCUMENTS.find(
      (candidate) => candidate.id === id,
    );
    if (!document) throw new NotFoundException('Internal document not found');

    return {
      id: document.id,
      title: document.title,
      titleEn: document.titleEn,
      content: await this.readDocument(document.fileName),
    };
  }

  async listDocuments() {
    const documents = await Promise.all(
      INTERNAL_DOCUMENTS.map(async (document) => ({
        id: document.id,
        title: document.title,
        titleEn: document.titleEn,
        content: await this.readDocument(document.fileName),
      })),
    );

    return { documents };
  }

  private readDocument(fileName: string) {
    return readFile(join(__dirname, 'internal-documents', fileName), 'utf8');
  }
}

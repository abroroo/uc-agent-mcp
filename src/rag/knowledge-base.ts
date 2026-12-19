import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { MemoryVectorStore } from '@langchain/classic/vectorstores/memory';
import { Document } from '@langchain/core/documents';
import type { EmbeddingsInterface } from '@langchain/core/embeddings';

const KNOWLEDGE_DIR = fileURLToPath(new URL('../../knowledge/', import.meta.url));

export interface KnowledgeHit {
  source: string;
  score: number;
  text: string;
}

export interface KnowledgeOptions {
  directory?: string;
  maxResults?: number;
  /** Cosine similarity below which a document counts as unrelated. */
  minScore?: number;
}

/** Help-desk search. The index is built on first use, so the server starts instantly. */
export class KnowledgeBase {
  private store?: Promise<MemoryVectorStore>;
  private readonly directory: string;
  private readonly maxResults: number;
  private readonly minScore: number;

  constructor(
    private readonly embeddings: EmbeddingsInterface,
    { directory = KNOWLEDGE_DIR, maxResults = 3, minScore = 0.3 }: KnowledgeOptions = {},
  ) {
    this.directory = directory;
    this.maxResults = maxResults;
    this.minScore = minScore;
  }

  async search(query: string): Promise<KnowledgeHit[]> {
    const store = await this.load();
    const results = await store.similaritySearchWithScore(query, this.maxResults);
    return results
      .filter(([, score]) => score >= this.minScore)
      .map(([document, score]) => ({
        source: document.metadata.source as string,
        score: Math.round(score * 100) / 100,
        text: document.pageContent,
      }));
  }

  private load(): Promise<MemoryVectorStore> {
    this.store ??= this.buildIndex().catch((error: unknown) => {
      this.store = undefined;
      throw error;
    });
    return this.store;
  }

  /** The sample documents are short, so each one is a single chunk. */
  private async buildIndex(): Promise<MemoryVectorStore> {
    const files = (await readdir(this.directory)).filter((file) => file.endsWith('.md')).sort();
    const documents = await Promise.all(
      files.map(
        async (source) =>
          new Document({
            pageContent: (await readFile(`${this.directory}/${source}`, 'utf8')).trim(),
            metadata: { source },
          }),
      ),
    );
    return MemoryVectorStore.fromDocuments(documents, this.embeddings);
  }
}

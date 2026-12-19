import { Embeddings } from '@langchain/core/embeddings';
import { expect, it } from 'vitest';
import { KnowledgeBase } from '../src/rag/knowledge-base.js';

const VOCABULARY = ['transfer', 'voicemail', 'headset', 'password', 'conference'];

/** Counts keywords, so the test needs no model download. The trailing 0.1 avoids zero vectors. */
class KeywordEmbeddings extends Embeddings {
  failures = 0;

  constructor() {
    super({});
  }

  embedQuery(text: string): Promise<number[]> {
    const lower = text.toLowerCase();
    return Promise.resolve([...VOCABULARY.map((word) => lower.split(word).length - 1), 0.1]);
  }

  embedDocuments(texts: string[]): Promise<number[][]> {
    if (this.failures-- > 0) return Promise.reject(new Error('download failed'));
    return Promise.all(texts.map((text) => this.embedQuery(text)));
  }
}

it('returns the best article with its source file', async () => {
  const [best] = await new KnowledgeBase(new KeywordEmbeddings()).search('headset');
  expect(best?.source).toBe('headset-setup.md');
  expect(best?.text).toContain('USB receiver');
});

it('drops results below the minimum score', async () => {
  const knowledge = new KnowledgeBase(new KeywordEmbeddings(), { minScore: 1.1 });
  expect(await knowledge.search('voicemail')).toEqual([]);
});

it('recovers after a failed index build', async () => {
  const embeddings = new KeywordEmbeddings();
  embeddings.failures = 1;
  const knowledge = new KnowledgeBase(embeddings);
  await expect(knowledge.search('headset')).rejects.toThrow('download failed');
  expect((await knowledge.search('headset'))[0]?.source).toBe('headset-setup.md');
});

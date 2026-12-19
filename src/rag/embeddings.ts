import { Embeddings } from '@langchain/core/embeddings';
import { pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';

const MODEL = 'Xenova/all-MiniLM-L6-v2';

/** Sentence embeddings computed on this machine. The model (about 25 MB) is downloaded once. */
export class LocalEmbeddings extends Embeddings {
  private extractor?: Promise<FeatureExtractionPipeline>;

  constructor() {
    super({});
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const extractor = await this.load();
    const output = await extractor(texts, { pooling: 'mean', normalize: true });
    return output.tolist() as number[][];
  }

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.embedDocuments([text]);
    return vector!;
  }

  private load(): Promise<FeatureExtractionPipeline> {
    this.extractor ??= pipeline('feature-extraction', MODEL, { dtype: 'q8' }).catch(
      (error: unknown) => {
        this.extractor = undefined; // Let the next call retry a failed download.
        throw error;
      },
    );
    return this.extractor;
  }
}

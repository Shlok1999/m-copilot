import { initLlama } from "llama.rn";
import { Asset } from "expo-asset";

let embeddingContext: any = null;

export async function loadEmbeddingModel() {

    if (embeddingContext) {
        return embeddingContext;
    }

    const asset = Asset.fromModule(
        require("../assets/models/qwen.gguf")
    );

    await asset.downloadAsync();

    console.log(
        "Loading embedding model:",
        asset.localUri
    );

    embeddingContext = await initLlama({
        model: asset.localUri!,
        embedding: true,
        n_ctx: 512,
        n_gpu_layers: 0,
    });

    console.log(
        "Embedding model loaded"
    );

    return embeddingContext;
}

export async function createEmbedding(
    text: string
) {

    const ctx =
        await loadEmbeddingModel();

    const result =
        await ctx.embedding(text);

    return result.embedding;
}
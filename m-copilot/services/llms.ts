import { initLlama } from "llama.rn";
import { Asset } from "expo-asset";

let context: any = null;

export async function loadModel() {

    if (context) {
        return context;
    }

    const asset = Asset.fromModule(
        require("../assets/models/qwen.gguf")
    );

    await asset.downloadAsync();

    console.log(
        "Loading model:",
        asset.localUri
    );

    context = await initLlama({
        model: asset.localUri!,
        n_ctx: 4096,
        n_gpu_layers: 0,
    });

    console.log(
        "Model loaded"
    );

    return context;
}

export async function askLocalModel(
    prompt: string
) {

    const ctx =
        await loadModel();

    console.log(
        "PROMPT LENGTH:",
        prompt.length
    );

    const result =
        await ctx.completion({

            prompt,

            // Give model enough room
            n_predict: 80,

            // Deterministic for RAG
            temperature: 0.1,

            // Reduce repetition
            repeat_penalty: 1.4,

            top_k: 40,
            top_p: 0.9,

            // IMPORTANT:
            // Remove stop sequences for debugging
        });

    console.log(
        "RAW COMPLETION:"
    );

    console.log(
        JSON.stringify(
            result,
            null,
            2
        )
    );

    console.log(
        "ANSWER LENGTH:",
        result.text?.length
    );

    return result.text?.trim() || "";
}
import fs from "fs";
import ollama from "ollama";

function cosineSimilarity(a, b) {
    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }

    return dot / (
        Math.sqrt(normA) *
        Math.sqrt(normB)
    );
}

const vectors = JSON.parse(
    fs.readFileSync(
        "./output/econ-vectors.json",
        "utf8"
    )
);

const query =
    "What is microeconomics?";

console.log(`\nQuery: ${query}\n`);

const queryEmbedding = await ollama.embed({
    model: "nomic-embed-text",
    input: query
});

const queryVector =
    queryEmbedding.embeddings[0];

const results = vectors
    .map(v => ({
        source: v.source,
        chunkId: v.chunkId,
        text: v.text,
        score: cosineSimilarity(
            queryVector,
            v.embedding
        )
    }))
    .filter(r => r.score > 0.50);

results.sort(
    (a, b) => b.score - a.score
);

const topResults =
    results.slice(0, 5);

console.log(
    `Found ${topResults.length} matching chunks\n`
);

topResults.forEach(
    (result, index) => {

        console.log(
            `====================`
        );

        console.log(
            `Result ${index + 1}`
        );

        console.log(
            `====================`
        );

        console.log(
            `Source: ${result.source}`
        );

        console.log(
            `Chunk: ${result.chunkId}`
        );

        console.log(
            `Score: ${result.score.toFixed(4)}`
        );

        console.log(
            "\nPreview:\n"
        );

        console.log(
            result.text.substring(0, 600)
        );

        console.log("\n");
    }
);
import vectors from "../assets/vectors/econ-vectors.json";

function cosineSimilarity(
    a: number[],
    b: number[]
) {

    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {

        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];

    }

    return (
        dot /
        (
            Math.sqrt(normA) *
            Math.sqrt(normB)
        )
    );
}

export function searchVectors(
    queryEmbedding: number[],
    topK = 3
) {

    const results = vectors
        .map((v: any) => ({
            text: v.text,
            score: cosineSimilarity(
                queryEmbedding,
                v.embedding
            )
        }))
        .sort(
            (a, b) => b.score - a.score
        );

    return results.slice(0, topK);
}
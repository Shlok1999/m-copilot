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

// Load vectors ONCE when server starts
const vectors = JSON.parse(
    fs.readFileSync(
        "./output/econ-vectors.json",
        "utf8"
    )
);

export async function askQuestion(query) {

    console.log(
        "\nSearching manuals..."
    );

    const queryEmbedding =
        await ollama.embed({
            model: "nomic-embed-text",
            input: query
        });

    const queryVector =
        queryEmbedding.embeddings[0];

    const results = vectors
        .map(v => ({
            text: v.text,
            score: cosineSimilarity(
                queryVector,
                v.embedding
            )
        }))
        .sort(
            (a, b) =>
                b.score - a.score
        );

    const topChunks = results
        .slice(0, 3)
        .map(r => r.text);

    const prompt = `
You are an assistant answering questions about the book
"Foundations of Economics" by Yanis Varoufakis.

Use ONLY the provided context.

Rules:
- Do not use outside knowledge.
- If the answer is not present in the context, reply exactly:
"I could not find that information in the book."
- Give complete answers.
- Answer in full sentences.
- Do not quote large passages verbatim.
- Summarize the relevant information from the context.

CONTEXT:

${topChunks.join("\n\n")}

QUESTION:

${query}

ANSWER:
`;

    const response =
        await ollama.chat({
            model: "gemma3:4b",
            messages: [
                {
                    role: "user",
                    content: prompt
                }
            ]
        });

    return response.message.content;
}
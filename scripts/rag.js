import fs from "fs";
import readline from "readline";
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

async function askQuestion(query) {

    console.log("\nSearching manuals...\n");

    const queryEmbedding = await ollama.embed({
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
        .sort((a, b) => b.score - a.score);

    const topChunks = results
        .slice(0, 3)
        .map(r => r.text);

    const prompt = `
You are an expert assistant.

Answer ONLY using the context below.

If the answer is not found in the context,
respond exactly:

"I could not find that information in the manuals."

Context:

${topChunks.join("\n\n")}

Question:

${query}
`;

    const response = await ollama.chat({
        model: "gemma3:4b",
        messages: [
            {
                role: "user",
                content: prompt
            }
        ]
    });

    console.log("\n====================");
    console.log("ANSWER");
    console.log("====================\n");

    console.log(
        response.message.content
    );

    console.log("\n====================");
    console.log("SOURCES");
    console.log("====================\n");

    topChunks.forEach((chunk, index) => {
        console.log(
            `\n--- Source ${index + 1} ---\n`
        );

        console.log(
            chunk.substring(0, 400)
        );

        console.log("\n");
    });
}

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function chat() {

    rl.question(
        "\nAsk a question: ",
        async (question) => {

            if (
                question.toLowerCase() === "exit"
            ) {
                rl.close();
                return;
            }

            try {
                await askQuestion(question);
            } catch (err) {
                console.error(err);
            }

            chat();
        }
    );
}

console.log(
    "\nOffline RAG Assistant Started"
);

console.log(
    "Type 'exit' to quit\n"
);

chat();
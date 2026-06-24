import { createEmbedding }
    from "./embedding";

import { searchVectors }
    from "./vectorStore";

import { askLocalModel }
    from "./llms";

export async function askOfflineRag(
    question: string
) {

    const embedding =
        await createEmbedding(
            question
        );

    const results =
        searchVectors(
            embedding,
            2
        );

    if (
        !results.length
    ) {
        return "No information found.";
    }

    console.log("\nTOP RESULTS:");

    results.forEach(
        (result, index) => {

            console.log(
                `Result ${index + 1}`
            );

            console.log(
                "Score:",
                result.score
            );

            console.log(
                result.text.substring(
                    0,
                    200
                )
            );

            console.log("\n");
        }
    );

    // Confidence threshold
    if (
        results[0].score < 0.55
    ) {
        return "I could not find that information in the book.";
    }

    const context =
        results
            .map(
                (result, index) => `
[Excerpt ${index + 1}]

${result.text}
`
            )
            .join("\n\n");

    const prompt = `
You are an AI assistant answering questions about:

"Foundations of Economics: A Beginner's Companion"
by Yanis Varoufakis.

Use ONLY the information found in the excerpts.

Rules:

- Use only the excerpts.
- Do not use outside knowledge.
- Give one concise answer.
- Do not repeat information.
- Do not restate the same idea twice.
- Use complete sentences.
- Keep the answer under 100 words.
- If the answer is not found, respond exactly:

"I could not find that information in the book."

EXCERPTS:

${context}

QUESTION:

${question}

ANSWER:
`;

    console.log(
        "CONTEXT LENGTH:",
        context.length
    );

    console.log(
        "BEST SCORE:",
        results[0].score
    );

    console.log(
        "QUESTION:",
        question
    );

    const answer =
        await askLocalModel(
            prompt
        );

    console.log(
        "CHAT ANSWER:",
        answer
    );

    return answer;
}
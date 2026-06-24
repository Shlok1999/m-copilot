import ollama from "ollama";

const response = await ollama.embed({
    model: "nomic-embed-text",
    input: "How do I start the emergency generator?"
});

console.log(
    response.embeddings[0].length
);
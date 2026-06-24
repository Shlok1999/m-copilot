import fs from "fs";
import ollama from "ollama";

const chunks = JSON.parse(
    fs.readFileSync(
        "./output/yanis-varoufakis-foundations-of-economics_-a-beginner_s-companion-taylor-and-francis-2002.chunks.json",
        "utf8"
    )
);

const vectors = [];

for (let i = 0; i < chunks.length; i++) {

    const chunk = chunks[i];

    console.log(
        `Embedding ${i + 1}/${chunks.length}`
    );

    const response = await ollama.embed({
        model: "nomic-embed-text",
        input: chunk.text
    });

    vectors.push({
        source: chunk.source,
        chunkId: chunk.chunks, // change to chunk.chunkId after fixing chunk.js
        text: chunk.text,
        embedding: response.embeddings[0]
    });
}

fs.writeFileSync(
    "./output/econ-vectors.json",
    JSON.stringify(vectors, null, 2)
);

console.log("Vector generation complete");
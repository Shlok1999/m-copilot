import fs from "fs";
import path from "path";
import { RecursiveCharacterTextSplitter }
    from "@langchain/textsplitters";

const outputDir = "./output";

const files = fs
    .readdirSync(outputDir)
    .filter(file => file.endsWith(".txt"));

const splitter =
    new RecursiveCharacterTextSplitter({
        chunkSize: 1000,
        chunkOverlap: 200,
    });

for (const file of files) {

    const text = fs.readFileSync(
        path.join(outputDir, file),
        "utf8"
    );

    const chunks =
        await splitter.splitText(text);

    console.log(
        `${file}: ${chunks.length} chunks`
    );

    const chunkObjects = chunks.map((chunk, index) => ({
        source: file.replace(".txt", ".pdf"),
        chunks: index,
        text: chunk
    }));

    fs.writeFileSync(
        path.join(
            outputDir,
            file.replace(".txt", ".chunks.json")
        ),
        JSON.stringify(chunkObjects, null, 2)
    );
}
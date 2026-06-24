import fs from "fs";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const pdf = require("pdf-parse");

const manualsDir = "./data/manuals";
const outputDir = "./output";

if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir);
}

const files = fs
    .readdirSync(manualsDir)
    .filter(file => file.endsWith(".pdf"));

for (const file of files) {

    console.log(`Processing ${file}`);

    const buffer = fs.readFileSync(
        path.join(manualsDir, file)
    );

    const result = await pdf(buffer);

    fs.writeFileSync(
        path.join(
            outputDir,
            file.replace(".pdf", ".txt")
        ),
        result.text
    );

    console.log(
        `Saved ${file.replace(".pdf", ".txt")}`
    );

    console.log(
        `Characters: ${result.text.length}`
    );
}
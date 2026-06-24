import express from "express";
import cors from "cors";

import { askQuestion } from "./services/ragService.js";

const app = express();

app.use(cors());
app.use(express.json());

app.post("/chat", async (req, res) => {

    try {

        const message =
            req.body.message;

        console.log(
            "Question:",
            message
        );

        const answer =
            await askQuestion(
                message
            );

        res.json({
            answer
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            answer:
                "Error processing request"
        });

    }

});

app.listen(
    3000,
    "0.0.0.0",
    () => {
        console.log(
            "Server running on port 3000"
        );
    }
);
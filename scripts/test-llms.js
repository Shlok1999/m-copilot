import ollama from "ollama";

const response = await ollama.chat({
    model: "gemma3:4b",
    messages: [
        {
            role: "user",
            content: "What is a ballast pump?"
        }
    ]
});

console.log(response.message.content);
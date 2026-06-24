import * as FileSystem from "expo-file-system";

const MODEL_URL =
    "../assets/models/qwen.gguf";

export const MODEL_PATH =
    FileSystem.documentDirectory +
    "qwen.gguf";

export async function downloadModel() {

    console.log(
        "Downloading model..."
    );

    const result =
        await FileSystem.downloadAsync(
            MODEL_URL,
            MODEL_PATH
        );

    console.log(
        "Model downloaded:",
        result.uri
    );

    return result.uri;
}

export async function modelExists() {

    const info =
        await FileSystem.getInfoAsync(
            MODEL_PATH
        );

    return info.exists;
}
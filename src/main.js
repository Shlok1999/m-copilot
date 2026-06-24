import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { getLlama, LlamaChatSession } from 'node-llama-cpp';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const pdf = require('pdf-parse');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Workspace directories
const WORKSPACE_DIR = path.resolve(__dirname, '..');
let OUTPUT_DIR = path.join(WORKSPACE_DIR, 'output');

// Setup output directory and copy packaged manuals on ready
function initializeDirectories() {
    if (app.isPackaged) {
        OUTPUT_DIR = path.join(app.getPath('userData'), 'output');
    }

    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    // If packaged, copy pre-packaged vector databases to user writable folder
    if (app.isPackaged) {
        const packagedOutputDir = path.join(__dirname, '..', 'output');
        try {
            if (fs.existsSync(packagedOutputDir)) {
                const files = fs.readdirSync(packagedOutputDir);
                for (const file of files) {
                    const srcPath = path.join(packagedOutputDir, file);
                    const destPath = path.join(OUTPUT_DIR, file);
                    if (!fs.existsSync(destPath)) {
                        fs.copyFileSync(srcPath, destPath);
                        console.log(`Copied pre-packaged vector store ${file} to writable userData`);
                    }
                }
            }
        } catch (error) {
            console.error('Failed to copy pre-packaged manuals:', error);
        }
    }
}

let mainWindow;
let loadedVectors = null;
let loadedManualName = null;

// Native Model Engine state
let llama = null;
let embeddingModel = null;
let embeddingContext = null;
let chatModel = null;
let chatContext = null;
let engineStatus = 'idle'; // 'idle', 'loading', 'ready', 'failed'
let engineError = null;

async function initNativeEngine() {
    engineStatus = 'loading';
    console.log("Initializing Native GGUF Model Engine...");
    try {
        const modelsDir = app.isPackaged
            ? path.join(process.resourcesPath, 'data', 'models')
            : path.join(WORKSPACE_DIR, 'data', 'models');
        const qwenPath = path.join(modelsDir, 'qwen.gguf');
        const nomicPath = path.join(modelsDir, 'nomic.gguf');

        if (!fs.existsSync(qwenPath) || !fs.existsSync(nomicPath)) {
            throw new Error(`Model files not found. Ensure nomic.gguf and qwen.gguf are in data/models/`);
        }

        console.log("Loading Llama engine...");
        llama = await getLlama();

        console.log("Loading nomic.gguf embedding model...");
        embeddingModel = await llama.loadModel({
            modelPath: nomicPath
        });
        embeddingContext = await embeddingModel.createEmbeddingContext();

        console.log("Loading qwen.gguf chat model...");
        chatModel = await llama.loadModel({
            modelPath: qwenPath
        });
        chatContext = await chatModel.createContext({
            contextSize: 2048
        });

        console.log("Native Model Engine successfully initialized!");
        engineStatus = 'ready';
    } catch (error) {
        console.error("Failed to initialize Native Model Engine:", error);
        engineStatus = 'failed';
        engineError = error.message;
    }
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1100,
        height: 780,
        minWidth: 800,
        minHeight: 600,
        titleBarStyle: 'hiddenInset', // iOS/macOS aesthetic window controls
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    mainWindow.webContents.openDevTools();

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

app.whenReady().then(() => {
    initializeDirectories();
    createWindow();
    initNativeEngine(); // Initialize models asynchronously in background

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// Cosine similarity for RAG
function cosineSimilarity(a, b) {
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// IPC Handlers

// 1. Check native model loading status
ipcMain.handle('check-ollama-status', async () => {
    return {
        running: engineStatus === 'ready',
        loading: engineStatus === 'loading',
        failed: engineStatus === 'failed',
        error: engineError
    };
});

// 2. List all available manuals in the output directory
ipcMain.handle('list-manuals', async () => {
    try {
        if (!fs.existsSync(OUTPUT_DIR)) {
            return [];
        }
        const files = fs.readdirSync(OUTPUT_DIR);
        // Look for any files containing 'vectors.json' (e.g. econ-vectors.json or yanis-vectors.json)
        const manuals = files
            .filter(file => file.endsWith('vectors.json'))
            .map(file => {
                let displayName = file.replace('-vectors.json', '').replace('vectors.json', '');
                displayName = displayName
                    .split(/[-_]/)
                    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                    .join(' ')
                    .trim();

                return {
                    filename: file,
                    displayName: displayName || 'Manual'
                };
            });

        return manuals;
    } catch (error) {
        console.error('Failed to list manuals:', error);
        return [];
    }
});

// 3. File dialog to select a PDF manual
ipcMain.handle('select-pdf-file', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [{ name: 'PDF Manuals', extensions: ['pdf'] }]
    });

    if (result.canceled || result.filePaths.length === 0) {
        return null;
    }
    return result.filePaths[0];
});

// 4. Ingest, chunk, embed, and store a PDF manual on-the-fly
ipcMain.handle('ingest-pdf', async (event, filePath) => {
    try {
        if (!fs.existsSync(filePath)) {
            throw new Error(`File does not exist: ${filePath}`);
        }

        const filename = path.basename(filePath);
        const displayName = filename.replace('.pdf', '');

        console.log(`Starting ingestion for PDF: ${filename}`);

        // Read and parse PDF text
        const buffer = fs.readFileSync(filePath);
        const parsedPdf = await pdf(buffer);
        const text = parsedPdf.text;

        if (!text || text.trim().length === 0) {
            throw new Error('PDF file appears to be empty or contains no readable text.');
        }

        console.log(`Parsed ${text.length} characters from PDF.`);

        // Chunk text using LangChain splitter
        const splitter = new RecursiveCharacterTextSplitter({
            chunkSize: 1000,
            chunkOverlap: 200,
        });
        const chunks = await splitter.splitText(text);
        console.log(`Split text into ${chunks.length} chunks.`);

        const vectors = [];

        // Check if local embedding model is ready
        if (engineStatus !== 'ready' || !embeddingContext) {
            throw new Error('Native Model Engine is not ready yet. Please wait a few seconds and try again.');
        }

        // Generate embeddings for each chunk
        for (let i = 0; i < chunks.length; i++) {
            // Send progress update back to UI
            const percent = Math.round(((i + 1) / chunks.length) * 100);
            mainWindow.webContents.send('ingest-progress', {
                filename,
                percent,
                chunk: i + 1,
                total: chunks.length
            });

            const embeddingResult = await embeddingContext.getEmbeddingFor(chunks[i]);
            const vector = embeddingResult.vector;

            vectors.push({
                source: filename,
                chunkId: i,
                text: chunks[i],
                embedding: vector
            });
        }

        // Write vectors file
        const safeName = displayName.toLowerCase().replace(/[^a-z0-9]/g, '-');
        const vectorFile = `${safeName}-vectors.json`;
        const vectorPath = path.join(OUTPUT_DIR, vectorFile);

        fs.writeFileSync(vectorPath, JSON.stringify(vectors, null, 2));
        console.log(`Saved vector store to ${vectorFile}`);

        return {
            success: true,
            filename: vectorFile,
            displayName: displayName.split(/[-_]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
        };

    } catch (error) {
        console.error('Ingestion failed:', error);
        return {
            success: false,
            error: error.message
        };
    }
});

// 5. Query chat with active manual (RAG implementation)
ipcMain.handle('chat-query', async (event, { manual, question, history }) => {
    try {
        if (engineStatus !== 'ready') {
            throw new Error(`Native local model engine is not ready yet (Current status: ${engineStatus}). Please wait a few seconds and try again.`);
        }

        const vectorPath = path.join(OUTPUT_DIR, manual);
        if (!fs.existsSync(vectorPath)) {
            throw new Error(`Manual vectors file not found: ${manual}`);
        }

        // Cache loaded vectors in memory if matching active manual
        if (loadedManualName !== manual || !loadedVectors) {
            console.log(`Loading manual vectors: ${manual}`);
            const data = fs.readFileSync(vectorPath, 'utf8');
            loadedVectors = JSON.parse(data);
            loadedManualName = manual;
        }

        if (!loadedVectors || loadedVectors.length === 0) {
            return { answer: 'The selected manual is empty or contains no content.' };
        }

        // Formulate a search query that carries over context from the last message to improve retrieval of followups
        let retrievalQuery = question;
        if (history && history.length > 0) {
            const lastUserMessage = [...history].reverse().find(m => m.role === 'user');
            if (lastUserMessage) {
                retrievalQuery = `${lastUserMessage.content} ${question}`;
            }
        }

        console.log(`Searching vectors for question: "${question}" (Retrieval Query: "${retrievalQuery}")`);

        // 1. Generate query embedding using local GGUF context
        const queryEmbedding = await embeddingContext.getEmbeddingFor(retrievalQuery);
        const queryVector = queryEmbedding.vector;

        if (!queryVector) {
            throw new Error("Failed to generate embedding vector from local nomic model.");
        }

        // 2. Score similarity and retrieve top results
        const results = loadedVectors
            .map(v => ({
                text: v.text,
                score: cosineSimilarity(queryVector, v.embedding)
            }))
            .sort((a, b) => b.score - a.score);

        // Confidence threshold check
        const bestScore = results[0]?.score || 0;
        console.log(`Best retrieval score: ${bestScore.toFixed(4)}`);

        if (bestScore < 0.35) {
            return {
                answer: 'I could not find that information in the book.',
                sources: []
            };
        }

        // Take top 3 relevant chunks
        const topChunks = results.slice(0, 3);
        const context = topChunks.map(r => r.text).join('\n\n');

        console.log(`=== RETRIEVED CONTEXT ===\n${context}\n=========================`);

        // Format conversation history for prompt injection
        let historyText = "";
        if (history && history.length > 0) {
            historyText = history.map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`).join('\n') + '\n';
        }

        // Formulate prompt
        const prompt = `
You are a helpful, offline AI assistant reading the book "Foundations of Economics" by Yanis Varoufakis.

Based ONLY on the following excerpts, please answer the user's question. If the answer is not present in the excerpts, say that you could not find that information in the book. Do not use outside knowledge.

EXCERPTS:
${context}

CONVERSATION HISTORY:
${historyText}User: ${question}

Assistant:
`;

        console.log('Generating response using local GGUF model (qwen.gguf)...');

        // 3. Query chat completion via local chat session
        const sequence = chatContext.getSequence();
        const session = new LlamaChatSession({
            contextSequence: sequence
        });

        let answer = "";
        try {
            answer = await session.prompt(prompt, {
                maxTokens: 150,
                temperature: 0.1
            });
        } finally {
            session.dispose();
            sequence.dispose(); // Explicitly release sequence slot back to context
        }

        console.log(`=== MODEL RESPONSE ===\n${answer}\n======================`);

        return {
            answer: answer.trim(),
            sources: topChunks.map(r => ({ text: r.text.substring(0, 150) + '...', score: r.score }))
        };

    } catch (error) {
        console.error('Chat query failed:', error);
        return {
            answer: `An error occurred while running local RAG query: ${error.message}`,
            sources: []
        };
    }
});

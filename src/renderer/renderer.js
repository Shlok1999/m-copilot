// State variables
const activeManual = { filename: 'econ-vectors.json', displayName: 'Foundations of Economics' };
let isOllamaRunning = false;
let conversationHistory = [];

// DOM Elements
const statusDot = document.getElementById('status-dot');
const statusLabel = document.getElementById('status-label');
const statusDetails = document.getElementById('status-details');
const statusCard = document.getElementById('ollama-status-card');

const messageFeed = document.getElementById('message-feed');
const welcomeContainer = document.getElementById('welcome-container');
const typingIndicator = document.getElementById('typing-indicator');

const chatInput = document.getElementById('chat-input');
const btnSend = document.getElementById('btn-send');

// Initial setup
document.addEventListener('DOMContentLoaded', () => {
    console.log("Renderer DOMContentLoaded loaded.");
    console.log("Checking window.api availability:", typeof window.api, window.api);
    checkOllamaStatus();

    // Focus chat input on load
    chatInput.focus();
    btnSend.disabled = !chatInput.value.trim();

    // Check Ollama status periodically
    setInterval(checkOllamaStatus, 8000);
});

// 1. Check native model engine status
async function checkOllamaStatus() {
    try {
        const status = await window.api.checkOllamaStatus();

        statusDot.className = 'status-dot'; // Reset class

        if (status.running) {
            isOllamaRunning = true;
            statusDot.classList.add('connected');
            statusLabel.textContent = 'Native Engine Ready';
            statusDetails.textContent = 'qwen + nomic loaded locally';
            statusCard.style.borderColor = 'rgba(163, 183, 99, 0.2)';
        } else if (status.loading) {
            statusDot.classList.add('warning', 'pulsing');
            statusLabel.textContent = 'Loading Models...';
            statusDetails.textContent = 'Loading GGUF files in memory';
            statusCard.style.borderColor = 'rgba(245, 166, 35, 0.2)';
        } else if (status.failed) {
            statusDot.classList.add('disconnected', 'pulsing');
            statusLabel.textContent = 'Engine Error';
            statusDetails.textContent = status.error || 'Failed to load model files';
            statusCard.style.borderColor = 'rgba(224, 86, 86, 0.2)';
        } else {
            statusDot.classList.add('disconnected', 'pulsing');
            statusLabel.textContent = 'Engine Offline';
            statusDetails.textContent = 'Native models are not initialized';
            statusCard.style.borderColor = 'rgba(224, 86, 86, 0.2)';
        }
    } catch (error) {
        console.error('Model status check failed:', error);
        isOllamaRunning = false;
        statusDot.className = 'status-dot disconnected pulsing';
        statusLabel.textContent = 'Connection Error';
        statusDetails.textContent = 'Failed to fetch status';
    }
}

// 2. Messaging Feed Interactions
function appendMessage(role, text, sources = []) {
    // Hide welcome overlay on first message
    if (welcomeContainer) {
        welcomeContainer.classList.add('hidden');
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';

    // Basic formatting for markdown bolding and paragraphs
    let formattedText = escapeHtml(text)
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/\n\n/g, '<br><br>')
        .replace(/\n/g, '<br>');

    bubble.innerHTML = formattedText;
    messageDiv.appendChild(bubble);

    // If there are sources/excerpts for RAG, append an expandable section
    if (role === 'assistant' && sources && sources.length > 0) {
        const sourcesDiv = document.createElement('div');
        sourcesDiv.className = 'message-sources';

        const toggle = document.createElement('div');
        toggle.className = 'sources-toggle';
        toggle.innerHTML = `
            <span>🔍 View Sources (${sources.length})</span>
            <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="2" fill="none" style="transition: transform 0.2s;">
                <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
        `;

        const list = document.createElement('div');
        list.className = 'sources-list hidden';

        sources.forEach((src) => {
            const item = document.createElement('div');
            item.className = 'source-item';
            item.innerHTML = `<strong>(Score: ${src.score.toFixed(3)})</strong> "${escapeHtml(src.text)}"`;
            list.appendChild(item);
        });

        toggle.addEventListener('click', () => {
            const isHidden = list.classList.contains('hidden');
            const svg = toggle.querySelector('svg');
            if (isHidden) {
                list.classList.remove('hidden');
                svg.style.transform = 'rotate(180deg)';
            } else {
                list.classList.add('hidden');
                svg.style.transform = 'rotate(0deg)';
            }
            scrollToBottom();
        });

        sourcesDiv.appendChild(toggle);
        sourcesDiv.appendChild(list);
        messageDiv.appendChild(sourcesDiv);
    }

    messageFeed.appendChild(messageDiv);
    scrollToBottom();
}

function scrollToBottom() {
    messageFeed.scrollTop = messageFeed.scrollHeight;
}

function escapeHtml(unsafe) {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// 3. Send Message Flow
async function handleSendMessage() {
    const text = chatInput.value.trim();
    console.log("handleSendMessage triggered. Text:", text);
    if (!text) return;

    // Disable inputs
    chatInput.value = '';
    chatInput.disabled = true;
    btnSend.disabled = true;

    appendMessage('user', text);

    // Show typing loader
    typingIndicator.classList.remove('hidden');
    scrollToBottom();

    try {
        const response = await window.api.chatQuery(
            activeManual.filename,
            text,
            conversationHistory
        );

        typingIndicator.classList.add('hidden');
        appendMessage('assistant', response.answer, response.sources);

        // Add current turn to conversation history
        conversationHistory.push({ role: 'user', content: text });
        conversationHistory.push({ role: 'assistant', content: response.answer });
    } catch (error) {
        console.error('Failed to get chat response:', error);
        typingIndicator.classList.add('hidden');
        appendMessage('assistant', `Failed to retrieve answer from local RAG engine. Make sure Ollama is running offline. Error: ${error.message}`);
    } finally {
        chatInput.disabled = false;
        chatInput.placeholder = `Ask a question about ${activeManual.displayName}...`;
        chatInput.focus();
        btnSend.disabled = !chatInput.value.trim();
    }
}

// Event Listeners for Input
chatInput.addEventListener('input', () => {
    btnSend.disabled = !chatInput.value.trim();
});

chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSendMessage();
    }
});

btnSend.addEventListener('click', handleSendMessage);

// Suggestion cards click handler
document.querySelectorAll('.suggestion-card').forEach(card => {
    card.addEventListener('click', () => {
        chatInput.value = card.dataset.query;
        btnSend.disabled = false;
        handleSendMessage();
    });
});

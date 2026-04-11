// server.js - Tameny Backend with Groq API (with conversation memory)
require('dotenv').config();
const express = require('express');
const Groq = require('groq-sdk');
const path = require('path');
const fs = require('fs');

// Load Tameny personality prompt
let systemPrompt = '';
try {
    systemPrompt = fs.readFileSync(path.join(__dirname, 'tameny_personality.txt'), 'utf8');
    console.log('✅ Loaded Tameny personality prompt');
} catch (err) {
    console.warn('⚠️ tameny_personality.txt not found, using fallback prompt');
    systemPrompt = `You are "Tameny Companion", an AI-powered health navigation assistant.
Your mission is to make preventive healthcare simple, human, and proactive.
Keep responses short (under 120 words), use simple language, never diagnose, and always guide toward actionable screening recommendations.`;
}

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));

// CORS
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

// HTML routes
app.get('/tamenny.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'tamenny.html'));
});
app.get('/tamenny', (req, res) => {
    res.sendFile(path.join(__dirname, 'tamenny.html'));
});

// Validate API key
if (!process.env.GROQ_API_KEY) {
    console.error('❌ GROQ_API_KEY missing in .env');
    process.exit(1);
}
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// CHAT endpoint with memory
app.post('/chat', async (req, res) => {
    try {
        const { message, history } = req.body;

        if (!message || typeof message !== 'string') {
            return res.status(400).json({ error: 'Message is required' });
        }
        if (message.trim().length === 0) {
            return res.status(400).json({ error: 'Message cannot be empty' });
        }

        // Build messages array: system prompt + conversation history + current message
        let messages = [
            { role: 'system', content: systemPrompt }
        ];
        
        if (history && Array.isArray(history) && history.length > 0) {
            messages = messages.concat(history);
        } else {
            // If no history, just add the current message
            messages.push({ role: 'user', content: message.trim() });
        }

        const completion = await groq.chat.completions.create({
            messages: messages,
            model: 'llama-3.3-70b-versatile',
            temperature: 0.7,
            max_tokens: 500
        });

        const reply = completion.choices[0]?.message?.content || 'Sorry, I could not generate a response.';
        res.json({ reply });
    } catch (error) {
        console.error('Groq error:', error.message);
        if (error.status === 401) return res.status(401).json({ error: 'Invalid API key' });
        if (error.status === 429) return res.status(429).json({ error: 'Rate limit exceeded' });
        res.status(500).json({ error: 'Internal server error' });
    }
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: `Cannot ${req.method} ${req.url}` });
});

// Start server
const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Tameny backend running on port ${PORT}`);
    console.log(`📡 Health: http://localhost:${PORT}/health`);
    console.log(`💬 Chat: POST http://localhost:${PORT}/chat`);
    console.log(`🌐 HTML: http://localhost:${PORT}/tamenny.html`);
});
server.on('error', (err) => console.error('❌ Server error:', err));

process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
// For Vercel serverless
// Export for Vercel (serverless)
module.exports = app;

// Local development server
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Tameny backend running on port ${PORT}`);
    console.log(`📡 Health: http://localhost:${PORT}/health`);
    console.log(`💬 Chat: POST http://localhost:${PORT}/chat`);
    console.log(`🌐 HTML: http://localhost:${PORT}/tamenny.html`);
  });
  });
}

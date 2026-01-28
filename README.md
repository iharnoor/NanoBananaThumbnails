# 🍌 Nano Banana Thumbnails

AI-Powered Thumbnail CTR Optimizer using Gemini API

## Features

- **Upload & Analyze**: Upload existing thumbnails and get AI-powered CTR improvement suggestions
- **Text-to-Concept**: Describe your thumbnail idea and get 2 distinct design variants
- **Dual Variants**: Every request generates 2 different approaches:
  - Variant 1: Bold & High-Energy approach
  - Variant 2: Strategic & Curiosity-Driven approach
- **Customizable System Prompt**: Edit `systemprompt.txt` to fine-tune the AI's recommendations

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Run the app:**
   ```bash
   npm start
   ```

3. **Open in browser:**
   The app will automatically open at `http://localhost:3000`

## Usage

### Option 1: Upload an Image
1. Click the upload area or drag & drop a thumbnail image
2. Click "Generate 2 Variants"
3. Get AI-powered analysis and improvement suggestions

### Option 2: Text Prompt
1. Type a description of your thumbnail idea in the text area
2. Click "Generate 2 Variants"
3. Get 2 different design concepts optimized for CTR

### Option 3: Both
1. Upload an image AND add additional context in the text prompt
2. Get hybrid analysis with custom improvements

## Customization

### System Prompt
Edit `systemprompt.txt` to customize how the AI analyzes and suggests improvements. The current prompt focuses on:
- Emotional triggers
- Text overlay optimization
- Visual composition
- Psychological hooks
- Platform optimization for YouTube

You can modify this file to focus on different platforms (TikTok, Instagram, etc.) or different CTR strategies.

### API Configuration
The Gemini API key is configured in `app.js`. To use a different key or model:

```javascript
const GEMINI_API_KEY = 'your-api-key-here';
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';
```

## Tech Stack

- HTML5 / CSS3 / JavaScript (Vanilla)
- Gemini API (gemini-1.5-flash model)
- http-server for local development

## Tips for Best Results

1. **For Image Analysis**: Upload high-quality images for better analysis
2. **For Text Prompts**: Be specific about colors, emotions, subjects, and text you want
3. **System Prompt**: Regularly update `systemprompt.txt` based on what works for your niche
4. **Iterate**: Generate multiple times with different prompts to explore options

## License

MIT

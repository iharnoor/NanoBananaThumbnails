// === Configuration ===
const CONFIG = {
    GEMINI_API_KEY: (typeof LOCAL_CONFIG !== 'undefined' && LOCAL_CONFIG.GEMINI_API_KEY) || '',

    // Text-only analysis (CTR tips, character description)
    GEMINI_API_URL: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent',

    // Image generation - Nano Banana Pro (primary)
    GEMINI_IMAGE_URL: 'https://generativelanguage.googleapis.com/v1beta/models/nano-banana-pro-preview:generateContent',

    // Fallback image generation model
    GEMINI_IMAGE_FALLBACK_URL: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent',

    // Default generation settings
    DEFAULT_ASPECT_RATIO: '16:9',
    DEFAULT_WIDTH: 1920,
    DEFAULT_HEIGHT: 1080,
    DEFAULT_RESOLUTION: '1K',
    NUM_VARIANTS: 2,

    // IndexedDB config
    DB_NAME: 'NanoBananaDB',
    DB_VERSION: 2,

    // Storage keys (used for both IndexedDB store names and localStorage migration)
    STORAGE_KEYS: {
        CHARACTERS: 'nb_characters',
        ELEMENTS: 'nb_elements',
        PROMPTS: 'nb_prompts',
        STYLES: 'nb_styles',
        CONTEXT: 'nb_context',
        HISTORY: 'nb_history'
    }
};

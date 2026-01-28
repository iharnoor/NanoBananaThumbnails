// === Library Manager - Character, Element & Prompt Storage (IndexedDB) ===

// === IndexedDB Storage Layer ===
class StorageDB {
    constructor() {
        this.db = null;
        this.stores = [
            CONFIG.STORAGE_KEYS.CHARACTERS,
            CONFIG.STORAGE_KEYS.ELEMENTS,
            CONFIG.STORAGE_KEYS.PROMPTS,
            CONFIG.STORAGE_KEYS.STYLES,
            CONFIG.STORAGE_KEYS.HISTORY
        ];
    }

    open() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(CONFIG.DB_NAME, CONFIG.DB_VERSION);

            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                for (const name of this.stores) {
                    if (!db.objectStoreNames.contains(name)) {
                        db.createObjectStore(name, { keyPath: 'id' });
                    }
                }
            };

            request.onsuccess = (e) => {
                this.db = e.target.result;
                resolve();
            };

            request.onerror = (e) => {
                console.error('IndexedDB open failed:', e.target.error);
                reject(e.target.error);
            };
        });
    }

    async getAll(storeName) {
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(storeName, 'readonly');
            const store = tx.objectStore(storeName);
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result || []);
            request.onerror = () => reject(request.error);
        });
    }

    async put(storeName, item) {
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            const request = store.put(item);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async delete(storeName, id) {
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            const request = store.delete(id);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async clear(storeName) {
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            const request = store.clear();
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async putAll(storeName, items) {
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            for (const item of items) {
                store.put(item);
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    }
}

// === Migrate localStorage data to IndexedDB (one-time) ===
async function migrateFromLocalStorage(db) {
    const migrated = localStorage.getItem('nb_migrated_to_idb');
    if (migrated) return;

    const keys = [
        CONFIG.STORAGE_KEYS.CHARACTERS,
        CONFIG.STORAGE_KEYS.ELEMENTS,
        CONFIG.STORAGE_KEYS.PROMPTS,
        CONFIG.STORAGE_KEYS.HISTORY
    ];

    for (const key of keys) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) continue;
            const items = JSON.parse(raw);
            if (Array.isArray(items) && items.length > 0) {
                // Ensure each item has an id (history items may not)
                const withIds = items.map((item, i) => {
                    if (!item.id) item.id = `migrated_${key}_${i}_${Date.now()}`;
                    return item;
                });
                await db.putAll(key, withIds);
            }
        } catch (e) {
            console.warn(`Migration failed for ${key}:`, e);
        }
    }

    localStorage.setItem('nb_migrated_to_idb', '1');
    // Clean up old localStorage data to free space
    for (const key of keys) {
        localStorage.removeItem(key);
    }
}

// === Library Manager ===
class LibraryManager {
    constructor() {
        this.db = new StorageDB();
        this.characters = [];
        this.elements = [];
        this.prompts = [];
        this.styles = [];
        this.selectedItems = { characters: [], elements: [], prompts: [], styles: [] };
    }

    async init() {
        await this.db.open();
        await migrateFromLocalStorage(this.db);
        this.characters = await this.db.getAll(CONFIG.STORAGE_KEYS.CHARACTERS);
        this.elements = await this.db.getAll(CONFIG.STORAGE_KEYS.ELEMENTS);
        this.prompts = await this.db.getAll(CONFIG.STORAGE_KEYS.PROMPTS);
        this.styles = await this.db.getAll(CONFIG.STORAGE_KEYS.STYLES);
    }

    _uuid() {
        return crypto.randomUUID ? crypto.randomUUID() :
            'xxxx-xxxx-xxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
    }

    // === Character Operations ===
    async addCharacter({ name, referenceImages, description, promptTemplate }) {
        const character = {
            id: this._uuid(),
            name,
            referenceImages: referenceImages || [],
            description: description || '',
            promptTemplate: promptTemplate || `${name}, ${description}`,
            createdAt: Date.now()
        };
        this.characters.push(character);
        await this.db.put(CONFIG.STORAGE_KEYS.CHARACTERS, character);
        return character;
    }

    async deleteCharacter(id) {
        this.characters = this.characters.filter(c => c.id !== id);
        await this.db.delete(CONFIG.STORAGE_KEYS.CHARACTERS, id);
        this.selectedItems.characters = this.selectedItems.characters.filter(c => c.id !== id);
    }

    getCharacter(id) {
        return this.characters.find(c => c.id === id);
    }

    // === Element Operations ===
    async addElement({ name, type, thumbnail, prompt }) {
        const element = {
            id: this._uuid(),
            name,
            type: type || 'background',
            thumbnail: thumbnail || null,
            prompt: prompt || '',
            createdAt: Date.now()
        };
        this.elements.push(element);
        await this.db.put(CONFIG.STORAGE_KEYS.ELEMENTS, element);
        return element;
    }

    async deleteElement(id) {
        this.elements = this.elements.filter(e => e.id !== id);
        await this.db.delete(CONFIG.STORAGE_KEYS.ELEMENTS, id);
        this.selectedItems.elements = this.selectedItems.elements.filter(e => e.id !== id);
    }

    getElement(id) {
        return this.elements.find(e => e.id === id);
    }

    // === Prompt Template Operations ===
    async addPromptTemplate({ name, prompt }) {
        const template = {
            id: this._uuid(),
            name,
            prompt: prompt || '',
            createdAt: Date.now()
        };
        this.prompts.push(template);
        await this.db.put(CONFIG.STORAGE_KEYS.PROMPTS, template);
        return template;
    }

    async deletePromptTemplate(id) {
        this.prompts = this.prompts.filter(p => p.id !== id);
        await this.db.delete(CONFIG.STORAGE_KEYS.PROMPTS, id);
        this.selectedItems.prompts = this.selectedItems.prompts.filter(p => p.id !== id);
    }

    // === Style Operations ===
    async addStyle({ name, background, textStyle, thumbnail }) {
        const style = {
            id: this._uuid(),
            name,
            background: background || '',
            textStyle: textStyle || '',
            thumbnail: thumbnail || null,
            createdAt: Date.now()
        };
        this.styles.push(style);
        await this.db.put(CONFIG.STORAGE_KEYS.STYLES, style);
        return style;
    }

    async deleteStyle(id) {
        this.styles = this.styles.filter(s => s.id !== id);
        await this.db.delete(CONFIG.STORAGE_KEYS.STYLES, id);
        this.selectedItems.styles = this.selectedItems.styles.filter(s => s.id !== id);
    }

    getStyle(id) {
        return this.styles.find(s => s.id === id);
    }

    // === History Operations ===
    async loadHistory() {
        return await this.db.getAll(CONFIG.STORAGE_KEYS.HISTORY);
    }

    async addHistory(item) {
        if (!item.id) item.id = `hist_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        await this.db.put(CONFIG.STORAGE_KEYS.HISTORY, item);
    }

    async clearHistory() {
        await this.db.clear(CONFIG.STORAGE_KEYS.HISTORY);
    }

    // === Selection Management ===
    toggleSelect(type, id) {
        const list = this.selectedItems[type];
        const item = type === 'characters' ? this.getCharacter(id) :
                     type === 'elements' ? this.getElement(id) :
                     type === 'styles' ? this.getStyle(id) :
                     this.prompts.find(p => p.id === id);

        if (!item) return;

        const idx = list.findIndex(i => i.id === id);
        if (idx >= 0) {
            list.splice(idx, 1);
        } else {
            list.push(item);
        }
        return this.selectedItems;
    }

    isSelected(type, id) {
        return this.selectedItems[type].some(i => i.id === id);
    }

    clearSelection() {
        this.selectedItems = { characters: [], elements: [], prompts: [], styles: [] };
    }

    getSelectedCount() {
        return this.selectedItems.characters.length +
               this.selectedItems.elements.length +
               this.selectedItems.prompts.length +
               this.selectedItems.styles.length;
    }

    // === Build prompt from selections ===
    buildPromptFromSelections(userPrompt, context) {
        let parts = [];

        for (const char of this.selectedItems.characters) {
            parts.push(`Character: "${char.name}" - ${char.description}`);
        }

        for (const elem of this.selectedItems.elements) {
            parts.push(`Element (${elem.type}): "${elem.name}" - ${elem.prompt}`);
        }

        for (const style of this.selectedItems.styles) {
            parts.push(`Style: "${style.name}" — Background: ${style.background}, Text: ${style.textStyle}`);
        }

        for (const tmpl of this.selectedItems.prompts) {
            let p = tmpl.prompt;
            if (this.selectedItems.characters.length > 0) {
                p = p.replace(/\{character\}/g, this.selectedItems.characters[0].name);
            }
            if (context?.title) {
                p = p.replace(/\{title\}/g, context.title);
            }
            parts.push(`Template: ${p}`);
        }

        if (context) {
            if (context.title) parts.push(`Video title: "${context.title}"`);
            if (context.niche) parts.push(`Channel niche: ${context.niche}`);
            if (context.audience) parts.push(`Target audience: ${context.audience}`);
            if (context.style) parts.push(`Thumbnail style: ${context.style}`);
        }

        let fullPrompt = userPrompt || '';
        if (parts.length > 0) {
            fullPrompt += '\n\n--- Context & Elements ---\n' + parts.join('\n');
        }

        return fullPrompt;
    }

    // === Get reference images for selected characters ===
    getSelectedReferenceImages() {
        const images = [];
        for (const char of this.selectedItems.characters) {
            for (const img of char.referenceImages) {
                images.push(img);
            }
        }
        return images;
    }
}

// === Render helpers for library UI ===
function renderLibraryCard(item, type) {
    const thumbContent = item.referenceImages?.[0]
        ? `<img src="${item.referenceImages[0]}" alt="${item.name}">`
        : item.thumbnail
        ? `<img src="${item.thumbnail}" alt="${item.name}">`
        : type === 'characters' ? '👤'
        : type === 'elements' ? '🎨'
        : type === 'styles' ? '✨'
        : '📝';

    const typeLabel = type === 'characters' ? 'Character'
        : type === 'elements' ? item.type || 'Element'
        : type === 'styles' ? 'Style'
        : 'Template';

    const isSelected = library.isSelected(type, item.id);

    return `
        <div class="library-card ${isSelected ? 'selected' : ''}" data-id="${item.id}" data-type="${type}">
            <div class="library-card-thumb">${thumbContent}</div>
            <div class="library-card-info">
                <div class="library-card-name">${item.name}</div>
                <div class="library-card-type">${typeLabel}</div>
            </div>
            <div class="library-card-actions">
                <button class="btn-icon-sm delete-item" data-id="${item.id}" data-type="${type}" title="Delete">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
            </div>
        </div>
    `;
}

function renderAllLibraryItems() {
    const charList = document.getElementById('charactersList');
    const elemList = document.getElementById('elementsList');
    const promptList = document.getElementById('promptsList');

    if (charList) {
        charList.innerHTML = library.characters.length === 0
            ? '<p style="color: var(--text-dim); font-size: 0.85rem; text-align: center; padding: 20px;">No characters saved yet</p>'
            : library.characters.map(c => renderLibraryCard(c, 'characters')).join('');
    }

    if (elemList) {
        elemList.innerHTML = library.elements.length === 0
            ? '<p style="color: var(--text-dim); font-size: 0.85rem; text-align: center; padding: 20px;">No elements saved yet</p>'
            : library.elements.map(e => renderLibraryCard(e, 'elements')).join('');
    }

    if (promptList) {
        promptList.innerHTML = library.prompts.length === 0
            ? '<p style="color: var(--text-dim); font-size: 0.85rem; text-align: center; padding: 20px;">No prompt templates saved yet</p>'
            : library.prompts.map(p => renderLibraryCard(p, 'prompts')).join('');
    }

    const styleList = document.getElementById('stylesList');
    if (styleList) {
        styleList.innerHTML = library.styles.length === 0
            ? '<p style="color: var(--text-dim); font-size: 0.85rem; text-align: center; padding: 20px;">No styles saved yet</p>'
            : library.styles.map(s => renderLibraryCard(s, 'styles')).join('');
    }
}

// Global library instance
const library = new LibraryManager();

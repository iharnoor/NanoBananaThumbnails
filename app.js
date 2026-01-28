// === Nano Banana Pro - Main Application ===

let systemPrompt = '';
let uploadedImages = []; // { base64, dataUrl }
let currentContext = null;
let generationHistory = [];
const generatedImageStore = new Map(); // id -> base64 dataUrl (avoids DOM attribute bloat)

// === Mention State ===
const mentionState = {
    active: false,
    startPos: -1,
    query: '',
    activeIndex: 0,
    items: []
};

// === State ===
const state = {
    aspectRatio: '16:9',
    width: 1920,
    height: 1080,
    resolution: '1K',
    isGenerating: false
};

// === Init ===
async function init() {
    await library.init();
    await loadSystemPrompt();
    loadContext();
    await loadHistory();
    renderAllLibraryItems();
    renderHistory();
    setupEventListeners();
    autoResizeTextarea();
}

async function loadSystemPrompt() {
    try {
        const response = await fetch('systemprompt.txt');
        systemPrompt = await response.text();
    } catch {
        systemPrompt = 'You are an expert YouTube thumbnail designer. Create highly clickable 16:9 thumbnails.';
    }
}

function loadContext() {
    try {
        currentContext = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.CONTEXT));
    } catch {
        currentContext = null;
    }
}

async function loadHistory() {
    try {
        generationHistory = await library.loadHistory();
        // Sort by timestamp descending (newest first)
        generationHistory.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    } catch {
        generationHistory = [];
    }
}

// === Event Listeners ===
function setupEventListeners() {
    // Textarea auto-resize + mention detection
    const textarea = document.getElementById('promptInput');
    textarea.addEventListener('input', () => {
        autoResizeTextarea();
        handleMentionInput();
    });
    textarea.addEventListener('keydown', (e) => {
        // Handle mention dropdown navigation first
        if (mentionState.active) {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                mentionState.activeIndex = Math.min(mentionState.activeIndex + 1, mentionState.items.length - 1);
                renderMentionItems();
                return;
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                mentionState.activeIndex = Math.max(mentionState.activeIndex - 1, 0);
                renderMentionItems();
                return;
            } else if (e.key === 'Enter' && mentionState.items.length > 0) {
                e.preventDefault();
                selectMentionItem(mentionState.items[mentionState.activeIndex]);
                return;
            } else if (e.key === 'Escape') {
                e.preventDefault();
                closeMentionDropdown();
                return;
            }
        }
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleGenerate();
        }
    });

    // Generate button
    document.getElementById('generateBtn').addEventListener('click', handleGenerate);
    document.getElementById('regenerateBtn')?.addEventListener('click', handleGenerate);

    // Add images button
    document.getElementById('addImagesBtn').addEventListener('click', () => {
        document.getElementById('imageInput').click();
    });
    document.getElementById('imageInput').addEventListener('change', handleImageUpload);

    // Aspect ratio
    document.getElementById('aspectRatioBtn').addEventListener('click', (e) => {
        toggleDropdown('aspectRatioDropdown', e.currentTarget);
    });
    document.querySelectorAll('#aspectRatioDropdown .dropdown-item').forEach(btn => {
        btn.addEventListener('click', () => {
            state.aspectRatio = btn.dataset.ratio;
            state.width = parseInt(btn.dataset.width);
            state.height = parseInt(btn.dataset.height);
            document.getElementById('aspectRatioBtn').innerHTML =
                `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/></svg> ${state.aspectRatio}`;
            closeAllDropdowns();
        });
    });

    // Resolution
    document.getElementById('resolutionBtn').addEventListener('click', (e) => {
        toggleDropdown('resolutionDropdown', e.currentTarget);
    });
    document.querySelectorAll('#resolutionDropdown .dropdown-item').forEach(btn => {
        btn.addEventListener('click', () => {
            state.resolution = btn.dataset.res;
            document.getElementById('resolutionBtn').innerHTML =
                `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/></svg> ${state.resolution}`;
            closeAllDropdowns();
        });
    });

    // Context modal
    document.getElementById('contextBtn').addEventListener('click', () => {
        showModal('contextModal');
        if (currentContext) {
            document.getElementById('videoTitle').value = currentContext.title || '';
            document.getElementById('channelNiche').value = currentContext.niche || '';
            document.getElementById('targetAudience').value = currentContext.audience || '';
            document.getElementById('thumbnailStyle').value = currentContext.style || 'bold';
        }
    });
    document.getElementById('closeContextModal').addEventListener('click', () => hideModal('contextModal'));
    document.getElementById('saveContext').addEventListener('click', () => {
        currentContext = {
            title: document.getElementById('videoTitle').value,
            niche: document.getElementById('channelNiche').value,
            audience: document.getElementById('targetAudience').value,
            style: document.getElementById('thumbnailStyle').value
        };
        localStorage.setItem(CONFIG.STORAGE_KEYS.CONTEXT, JSON.stringify(currentContext));
        hideModal('contextModal');
    });

    // Elements button opens sidebar
    document.getElementById('elementsBtn').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
    });
    document.getElementById('closeSidebar').addEventListener('click', () => {
        document.getElementById('sidebar').classList.remove('open');
    });

    // Sidebar tabs
    document.querySelectorAll('.sidebar-tabs .tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.sidebar-tabs .tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
        });
    });

    // Library item clicks (delegation)
    document.querySelectorAll('.library-items').forEach(list => {
        list.addEventListener('click', async (e) => {
            const card = e.target.closest('.library-card');
            const deleteBtn = e.target.closest('.delete-item');

            if (deleteBtn) {
                e.stopPropagation();
                const { id, type } = deleteBtn.dataset;
                if (type === 'characters') await library.deleteCharacter(id);
                else if (type === 'elements') await library.deleteElement(id);
                else if (type === 'styles') await library.deleteStyle(id);
                else await library.deletePromptTemplate(id);
                renderAllLibraryItems();
                updateSelectedChips();
                return;
            }

            if (card) {
                const { id, type } = card.dataset;
                library.toggleSelect(type, id);
                renderAllLibraryItems();
                updateSelectedChips();
            }
        });
    });

    // Add character modal
    document.getElementById('addCharacterBtn').addEventListener('click', () => {
        showModal('characterModal');
        resetCharacterModal();
    });
    document.querySelectorAll('.close-modal').forEach(btn => {
        btn.addEventListener('click', () => hideModal(btn.dataset.modal));
    });

    // Character image upload
    const charImageZone = document.getElementById('charImageZone');
    charImageZone.addEventListener('click', () => document.getElementById('charImageInput').click());
    charImageZone.addEventListener('dragover', (e) => { e.preventDefault(); charImageZone.style.borderColor = 'var(--accent)'; });
    charImageZone.addEventListener('dragleave', () => { charImageZone.style.borderColor = ''; });
    charImageZone.addEventListener('drop', (e) => {
        e.preventDefault();
        charImageZone.style.borderColor = '';
        handleCharImageFiles(e.dataTransfer.files);
    });
    document.getElementById('charImageInput').addEventListener('change', (e) => {
        handleCharImageFiles(e.target.files);
    });

    // Auto-describe character
    document.getElementById('autoDescribeChar').addEventListener('click', handleAutoDescribe);

    // Save character
    document.getElementById('saveCharacter').addEventListener('click', handleSaveCharacter);

    // Add element modal
    document.getElementById('addElementBtn').addEventListener('click', () => {
        showModal('elementModal');
        resetElementModal();
    });

    // Element image upload
    const elemImageZone = document.getElementById('elemImageZone');
    elemImageZone.addEventListener('click', () => document.getElementById('elemImageInput').click());
    elemImageZone.addEventListener('dragover', (e) => { e.preventDefault(); elemImageZone.style.borderColor = 'var(--accent)'; });
    elemImageZone.addEventListener('dragleave', () => { elemImageZone.style.borderColor = ''; });
    elemImageZone.addEventListener('drop', (e) => {
        e.preventDefault();
        elemImageZone.style.borderColor = '';
        handleElemImageFile(e.dataTransfer.files[0]);
    });
    document.getElementById('elemImageInput').addEventListener('change', (e) => {
        handleElemImageFile(e.target.files[0]);
    });

    // Save element
    document.getElementById('saveElement').addEventListener('click', handleSaveElement);

    // Save prompt template
    document.getElementById('addPromptBtn').addEventListener('click', () => showModal('promptModal'));
    document.getElementById('savePromptTemplate').addEventListener('click', handleSavePromptTemplate);

    // Add style modal
    document.getElementById('addStyleBtn').addEventListener('click', () => {
        showModal('styleModal');
        resetStyleModal();
    });

    // Style image upload
    const styleImageZone = document.getElementById('styleImageZone');
    styleImageZone.addEventListener('click', () => document.getElementById('styleImageInput').click());
    styleImageZone.addEventListener('dragover', (e) => { e.preventDefault(); styleImageZone.style.borderColor = 'var(--accent)'; });
    styleImageZone.addEventListener('dragleave', () => { styleImageZone.style.borderColor = ''; });
    styleImageZone.addEventListener('drop', (e) => {
        e.preventDefault();
        styleImageZone.style.borderColor = '';
        handleStyleImageFile(e.dataTransfer.files[0]);
    });
    document.getElementById('styleImageInput').addEventListener('change', (e) => {
        handleStyleImageFile(e.target.files[0]);
    });

    // Save style
    document.getElementById('saveStyle').addEventListener('click', handleSaveStyle);

    // Clear selection
    document.getElementById('clearSelection').addEventListener('click', () => {
        library.clearSelection();
        renderAllLibraryItems();
        updateSelectedChips();
    });

    // Clear history
    document.getElementById('clearHistory')?.addEventListener('click', async () => {
        generationHistory = [];
        await library.clearHistory();
        renderHistory();
    });

    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.dropdown') && !e.target.closest('.action-btn')) {
            closeAllDropdowns();
        }
        if (!e.target.closest('.textarea-wrapper')) {
            closeMentionDropdown();
        }
        if (!e.target.closest('.modal') && e.target.classList.contains('modal-overlay')) {
            e.target.style.display = 'none';
        }
    });
}

// === Textarea Auto-resize ===
function autoResizeTextarea() {
    const ta = document.getElementById('promptInput');
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
}

// === Dropdown Helpers ===
function toggleDropdown(id, anchor) {
    closeAllDropdowns();
    const dropdown = document.getElementById(id);
    if (dropdown.style.display === 'block') {
        dropdown.style.display = 'none';
        return;
    }
    const rect = anchor.getBoundingClientRect();
    dropdown.style.top = (rect.bottom + 8) + 'px';
    dropdown.style.left = rect.left + 'px';
    dropdown.style.display = 'block';
}

function closeAllDropdowns() {
    document.querySelectorAll('.dropdown').forEach(d => d.style.display = 'none');
}

// === Modal Helpers ===
function showModal(id) {
    document.getElementById(id).style.display = 'flex';
}

function hideModal(id) {
    document.getElementById(id).style.display = 'none';
}

// === Image Upload (Main) ===
function handleImageUpload(e) {
    const files = Array.from(e.target.files);
    files.forEach(file => {
        if (!file.type.startsWith('image/')) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            uploadedImages.push({
                dataUrl: ev.target.result,
                base64: ev.target.result.split(',')[1]
            });
            updateReferencePreview();
        };
        reader.readAsDataURL(file);
    });
    e.target.value = '';
}

function updateReferencePreview() {
    const container = document.getElementById('referencePreview');
    const grid = document.getElementById('referenceImages');

    if (uploadedImages.length === 0) {
        container.style.display = 'none';
        return;
    }

    container.style.display = 'block';
    grid.innerHTML = uploadedImages.map((img, i) => `
        <div class="ref-img">
            <img src="${img.dataUrl}" alt="Reference ${i + 1}">
            <button class="ref-remove" onclick="removeUploadedImage(${i})">x</button>
        </div>
    `).join('');
}

function removeUploadedImage(index) {
    uploadedImages.splice(index, 1);
    updateReferencePreview();
}

// === Character Modal ===
let charTempImages = [];

function resetCharacterModal() {
    charTempImages = [];
    document.getElementById('charName').value = '';
    document.getElementById('charDescription').value = '';
    document.getElementById('charPreviewImages').innerHTML = '';
}

function handleCharImageFiles(files) {
    Array.from(files).slice(0, 5 - charTempImages.length).forEach(file => {
        if (!file.type.startsWith('image/')) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            charTempImages.push(e.target.result);
            renderCharPreviews();
        };
        reader.readAsDataURL(file);
    });
}

function renderCharPreviews() {
    document.getElementById('charPreviewImages').innerHTML =
        charTempImages.map(img => `<img src="${img}" alt="Reference">`).join('');
}

async function handleAutoDescribe() {
    if (charTempImages.length === 0) {
        alert('Please upload at least one reference image first.');
        return;
    }

    const btn = document.getElementById('autoDescribeChar');
    btn.textContent = 'Analyzing...';
    btn.disabled = true;

    try {
        const parts = [];
        // Add images
        for (const img of charTempImages) {
            parts.push({
                inline_data: {
                    mime_type: 'image/jpeg',
                    data: img.split(',')[1]
                }
            });
        }
        parts.push({
            text: `Analyze these reference images of a person/character. Create a detailed, concise description for AI image generation consistency. Include:
- Physical appearance (face shape, skin tone, hair color/style)
- Distinctive features (glasses, beard, scars, etc.)
- Typical expression/demeanor
- Clothing style if consistent

Format: A single paragraph, vivid and specific, suitable for use in image generation prompts.`
        });

        const response = await fetch(`${CONFIG.GEMINI_API_URL}?key=${CONFIG.GEMINI_API_KEY}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts }],
                generationConfig: { temperature: 0.3 }
            })
        });

        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.find(p => p.text)?.text || '';
        document.getElementById('charDescription').value = text;
    } catch (err) {
        console.error('Auto-describe error:', err);
        alert('Failed to auto-describe. Please write manually.');
    } finally {
        btn.textContent = 'Auto-Describe with AI';
        btn.disabled = false;
    }
}

async function handleSaveCharacter() {
    const name = document.getElementById('charName').value.trim();
    const description = document.getElementById('charDescription').value.trim();

    if (!name) {
        alert('Please enter a character name.');
        return;
    }

    const btn = document.getElementById('saveCharacter');
    btn.textContent = 'Saving...';
    btn.disabled = true;

    try {
        // Compress reference images for storage (512x512 JPEG at 70%)
        const compressed = await Promise.all(
            charTempImages.map(img => compressImage(img, 512, 512, 0.7))
        );

        await library.addCharacter({
            name,
            referenceImages: compressed,
            description,
            promptTemplate: `${name}, ${description}`
        });

        hideModal('characterModal');
        renderAllLibraryItems();
    } catch (err) {
        console.error('Save character error:', err);
        alert('Failed to save character: ' + err.message);
    } finally {
        btn.textContent = 'Save Character';
        btn.disabled = false;
    }
}

// === Element Modal ===
let elemTempImage = null;

function resetElementModal() {
    elemTempImage = null;
    document.getElementById('elemName').value = '';
    document.getElementById('elemType').value = 'background';
    document.getElementById('elemPrompt').value = '';
    document.getElementById('elemPreviewImage').innerHTML = '';
}

function handleElemImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        elemTempImage = e.target.result;
        document.getElementById('elemPreviewImage').innerHTML =
            `<img src="${elemTempImage}" style="width:100%;max-height:150px;object-fit:cover;border-radius:8px;margin-top:8px;" alt="Element preview">`;
    };
    reader.readAsDataURL(file);
}

async function handleSaveElement() {
    const name = document.getElementById('elemName').value.trim();
    const type = document.getElementById('elemType').value;
    const prompt = document.getElementById('elemPrompt').value.trim();

    if (!name) {
        alert('Please enter an element name.');
        return;
    }

    try {
        const thumbnail = elemTempImage ? await compressImage(elemTempImage, 512, 512, 0.7) : null;
        await library.addElement({ name, type, thumbnail, prompt });
        hideModal('elementModal');
        renderAllLibraryItems();
    } catch (err) {
        console.error('Save element error:', err);
        alert('Failed to save element: ' + err.message);
    }
}

// === Prompt Template Modal ===
async function handleSavePromptTemplate() {
    const name = document.getElementById('tmplName').value.trim();
    const prompt = document.getElementById('tmplPrompt').value.trim();

    if (!name || !prompt) {
        alert('Please fill in both name and prompt.');
        return;
    }

    try {
        await library.addPromptTemplate({ name, prompt });
        hideModal('promptModal');
        renderAllLibraryItems();
    } catch (err) {
        console.error('Save prompt error:', err);
        alert('Failed to save prompt: ' + err.message);
    }
}

// === Style Modal ===
let styleTempImage = null;

function resetStyleModal() {
    styleTempImage = null;
    document.getElementById('styleName').value = '';
    document.getElementById('styleBackground').value = '';
    document.getElementById('styleTextStyle').value = '';
    document.getElementById('stylePreviewImage').innerHTML = '';
}

function handleStyleImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        styleTempImage = e.target.result;
        document.getElementById('stylePreviewImage').innerHTML =
            `<img src="${styleTempImage}" style="width:100%;max-height:150px;object-fit:cover;border-radius:8px;margin-top:8px;" alt="Style preview">`;
    };
    reader.readAsDataURL(file);
}

async function handleSaveStyle() {
    const name = document.getElementById('styleName').value.trim();
    const background = document.getElementById('styleBackground').value.trim();
    const textStyle = document.getElementById('styleTextStyle').value.trim();

    if (!name) {
        alert('Please enter a style name.');
        return;
    }

    try {
        const thumbnail = styleTempImage ? await compressImage(styleTempImage, 512, 512, 0.7) : null;
        await library.addStyle({ name, background, textStyle, thumbnail });
        hideModal('styleModal');
        renderAllLibraryItems();
    } catch (err) {
        console.error('Save style error:', err);
        alert('Failed to save style: ' + err.message);
    }
}

// === Selected Chips UI ===
function updateSelectedChips() {
    const container = document.getElementById('selectedElements');
    const chipsDiv = document.getElementById('selectedChips');
    const count = library.getSelectedCount();

    if (count === 0) {
        container.style.display = 'none';
        return;
    }

    container.style.display = 'flex';
    let chips = '';

    for (const char of library.selectedItems.characters) {
        chips += `<span class="chip">${char.name} <button class="chip-remove" onclick="removeSelection('characters','${char.id}')">x</button></span>`;
    }
    for (const elem of library.selectedItems.elements) {
        chips += `<span class="chip">${elem.name} <button class="chip-remove" onclick="removeSelection('elements','${elem.id}')">x</button></span>`;
    }
    for (const style of library.selectedItems.styles) {
        chips += `<span class="chip">${style.name} <button class="chip-remove" onclick="removeSelection('styles','${style.id}')">x</button></span>`;
    }
    for (const tmpl of library.selectedItems.prompts) {
        chips += `<span class="chip">${tmpl.name} <button class="chip-remove" onclick="removeSelection('prompts','${tmpl.id}')">x</button></span>`;
    }

    chipsDiv.innerHTML = chips;
}

function removeSelection(type, id) {
    library.toggleSelect(type, id);
    renderAllLibraryItems();
    updateSelectedChips();
}

// === MAIN GENERATION ===
async function handleGenerate() {
    const userPrompt = document.getElementById('promptInput').value.trim();

    if (!userPrompt && uploadedImages.length === 0 && library.getSelectedCount() === 0) {
        alert('Please enter a prompt, upload images, or select elements from the library.');
        return;
    }

    state.isGenerating = true;
    const generateBtn = document.getElementById('generateBtn');
    generateBtn.disabled = true;
    generateBtn.classList.add('loading');

    // Show results section with loading state
    const resultsSection = document.getElementById('resultsSection');
    const gallery = document.getElementById('resultsGallery');
    resultsSection.style.display = 'block';

    gallery.innerHTML = Array.from({ length: CONFIG.NUM_VARIANTS }, (_, i) => `
        <div class="result-card" id="result-${i}">
            <div class="result-card-image">
                <div class="loading-spinner">
                    <div class="spinner"></div>
                    <span>Generating variant ${i + 1}...</span>
                </div>
            </div>
            <div class="result-card-footer">
                <span class="result-card-label">Variant ${i + 1}</span>
                <div class="result-card-btns"></div>
            </div>
        </div>
    `).join('');

    // Scroll to results
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    // Build the enriched prompt
    const enrichedPrompt = library.buildPromptFromSelections(userPrompt, currentContext);

    try {
        // Generate variants in parallel
        const promises = Array.from({ length: CONFIG.NUM_VARIANTS }, (_, i) =>
            generateThumbnail(enrichedPrompt, i)
        );

        const results = await Promise.allSettled(promises);

        results.forEach((result, i) => {
            const card = document.getElementById(`result-${i}`);
            if (!card) return;

            if (result.status === 'fulfilled' && result.value) {
                const { imageData, text } = result.value;
                renderResultCard(card, imageData, text, i);
            } else {
                const errMsg = result.reason?.message || 'Generation failed';
                card.querySelector('.result-card-image').innerHTML =
                    `<div class="error-message">${errMsg}</div>`;
            }
        });

        // Get CTR optimization tips
        getCTRSuggestions(enrichedPrompt);

    } catch (err) {
        console.error('Generation error:', err);
        gallery.innerHTML = `<div class="error-message">Error: ${err.message}</div>`;
    } finally {
        state.isGenerating = false;
        generateBtn.disabled = false;
        generateBtn.classList.remove('loading');
    }
}

async function generateThumbnail(prompt, variantIndex) {
    const variantStyle = variantIndex === 0
        ? 'Bold, high-energy, maximum visual impact, saturated colors, dramatic lighting'
        : 'Strategic, curiosity-driven, clean composition, psychological hooks, professional';

    const fullPrompt = `${systemPrompt}

Generate a YouTube thumbnail image with these specifications:
- Aspect ratio: ${state.aspectRatio} (${state.width}x${state.height})
- Style: ${variantStyle}
- High CTR design: bold colors, clear focal point, emotional impact
- Professional quality, vibrant, eye-catching

User request: ${prompt}

Create a high-quality, photorealistic YouTube thumbnail that would maximize click-through rate.`;

    const parts = [];

    // Add reference images from uploaded files
    for (const img of uploadedImages) {
        parts.push({
            inline_data: {
                mime_type: 'image/jpeg',
                data: img.base64
            }
        });
    }

    // Add character reference images
    const charRefImages = library.getSelectedReferenceImages();
    for (const imgDataUrl of charRefImages) {
        parts.push({
            inline_data: {
                mime_type: 'image/jpeg',
                data: imgDataUrl.split(',')[1]
            }
        });
    }

    // Add text prompt
    parts.push({ text: fullPrompt });

    const requestBody = {
        contents: [{ parts }],
        generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
            temperature: 0.8
        }
    };

    // Try primary model, then fallback
    let data;
    const urls = [CONFIG.GEMINI_IMAGE_URL, CONFIG.GEMINI_IMAGE_FALLBACK_URL];

    for (const url of urls) {
        const response = await fetch(`${url}?key=${CONFIG.GEMINI_API_KEY}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody)
        });

        if (response.ok) {
            data = await response.json();
            break;
        }

        // If last URL also failed, throw
        if (url === urls[urls.length - 1]) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error?.message || `API error: ${response.status}`);
        }
        // Otherwise try fallback
    }

    const candidate = data?.candidates?.[0]?.content?.parts || [];

    // Extract image and text from response
    let imageData = null;
    let text = '';

    for (const part of candidate) {
        // Handle both snake_case (inline_data) and camelCase (inlineData) response formats
        const imgPart = part.inline_data || part.inlineData;
        if (imgPart) {
            const mime = imgPart.mime_type || imgPart.mimeType || 'image/jpeg';
            imageData = `data:${mime};base64,${imgPart.data}`;
        }
        if (part.text) {
            text = part.text;
        }
    }

    // If no image was generated, fall back to text-only analysis
    if (!imageData) {
        // Try with image generation model
        return { imageData: null, text: text || 'Image generation not available. See CTR tips below.' };
    }

    // Save to history
    addToHistory(imageData, prompt);

    return { imageData, text };
}

function renderResultCard(card, imageData, text, index) {
    const imageDiv = card.querySelector('.result-card-image');
    const footerBtns = card.querySelector('.result-card-btns');

    if (imageData) {
        imageDiv.innerHTML = `<img src="${imageData}" alt="Generated thumbnail variant ${index + 1}">`;
        footerBtns.innerHTML = `
            <button class="btn-download" onclick="downloadImage('${index}')">Download</button>
            <button class="btn-save-elem" onclick="saveAsElement('${index}')">Save as Element</button>
        `;
        // Store image data in JS Map (not DOM attribute - avoids perf issues with large base64)
        generatedImageStore.set(String(index), imageData);
    } else {
        // Text-only response (analysis mode)
        imageDiv.innerHTML = `
            <div style="padding: 20px; overflow-y: auto; height: 100%;">
                <div class="variant-text">${formatText(text)}</div>
            </div>
        `;
    }
}

// === CTR Suggestions ===
async function getCTRSuggestions(prompt) {
    const panel = document.getElementById('suggestionsPanel');
    const content = document.getElementById('suggestionsContent');
    panel.style.display = 'block';
    content.innerHTML = '<div class="spinner" style="margin: 10px auto;"></div>';

    try {
        const response = await fetch(`${CONFIG.GEMINI_API_URL}?key=${CONFIG.GEMINI_API_KEY}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        text: `Based on this thumbnail request, provide 5 specific CTR optimization tips. Be concise and actionable.

Request: ${prompt}

Context: YouTube thumbnail, ${state.aspectRatio} aspect ratio, ${currentContext?.niche || 'general'} niche.

Format each tip as a bold title followed by a brief explanation.`
                    }]
                }],
                generationConfig: { temperature: 0.5 }
            })
        });

        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        content.innerHTML = `<div class="variant-text">${formatText(text)}</div>`;
    } catch {
        content.innerHTML = '<p style="color: var(--text-dim);">Could not load suggestions.</p>';
    }
}

// === Download & Save ===
function downloadImage(index) {
    const imageData = generatedImageStore.get(String(index));
    if (!imageData) return;

    const link = document.createElement('a');
    link.download = `nano-banana-thumbnail-${Date.now()}-v${parseInt(index) + 1}.png`;
    link.href = imageData;
    link.click();
}

async function saveAsElement(index) {
    const imageData = generatedImageStore.get(String(index));
    if (!imageData) return;

    const name = prompt('Element name:');
    if (!name) return;

    try {
        await library.addElement({
            name,
            type: 'background',
            thumbnail: imageData,
            prompt: document.getElementById('promptInput').value.trim()
        });
        renderAllLibraryItems();
    } catch (err) {
        console.error('Save element error:', err);
        alert('Failed to save element: ' + err.message);
    }
}

// === History ===
async function addToHistory(imageData, prompt) {
    try {
        const thumbnail = await compressImageForHistory(imageData);
        const item = {
            id: `hist_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            imageData: thumbnail,
            prompt: (prompt || '').substring(0, 200),
            timestamp: Date.now()
        };
        generationHistory.unshift(item);
        await library.addHistory(item);
        renderHistory();
    } catch (e) {
        console.error('Failed to save to history:', e);
    }
}

function compressImageForHistory(dataUrl) {
    return compressImage(dataUrl, 480, 270, 0.6);
}

function compressImage(dataUrl, maxW, maxH, quality) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            // Maintain aspect ratio within maxW x maxH
            let w = img.width, h = img.height;
            if (w > maxW) { h = h * (maxW / w); w = maxW; }
            if (h > maxH) { w = w * (maxH / h); h = maxH; }
            canvas.width = Math.round(w);
            canvas.height = Math.round(h);
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
    });
}

function renderHistory() {
    const section = document.getElementById('historySection');
    const grid = document.getElementById('historyGrid');

    if (generationHistory.length === 0) {
        section.style.display = 'none';
        return;
    }

    section.style.display = 'block';
    grid.innerHTML = generationHistory.map((item, i) => `
        <div class="history-item" onclick="loadHistoryItem(${i})" title="${item.prompt || 'Generated thumbnail'}">
            <img src="${item.imageData}" alt="History ${i + 1}">
        </div>
    `).join('');
}

function loadHistoryItem(index) {
    const item = generationHistory[index];
    if (!item) return;

    // Show in results
    const resultsSection = document.getElementById('resultsSection');
    const gallery = document.getElementById('resultsGallery');
    resultsSection.style.display = 'block';

    gallery.innerHTML = `
        <div class="result-card" id="result-history">
            <div class="result-card-image">
                <img src="${item.imageData}" alt="History thumbnail">
            </div>
            <div class="result-card-footer">
                <span class="result-card-label">${item.prompt?.substring(0, 40) || 'Generated'}</span>
                <div class="result-card-btns">
                    <button class="btn-download" onclick="downloadHistoryImage(${index})">Download</button>
                </div>
            </div>
        </div>
    `;
}

function downloadHistoryImage(index) {
    const item = generationHistory[index];
    if (!item) return;

    const link = document.createElement('a');
    link.download = `nano-banana-thumbnail-${item.timestamp}.png`;
    link.href = item.imageData;
    link.click();
}

// === Utility ===
function formatText(text) {
    return text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n\n/g, '</p><p>')
        .replace(/\n/g, '<br>');
}

// === @ Mention System ===
function handleMentionInput() {
    const textarea = document.getElementById('promptInput');
    const cursorPos = textarea.selectionStart;
    const text = textarea.value;

    // Scan backward from cursor for @ preceded by whitespace or at start
    let atPos = -1;
    for (let i = cursorPos - 1; i >= 0; i--) {
        if (text[i] === '@') {
            if (i === 0 || /\s/.test(text[i - 1])) {
                atPos = i;
            }
            break;
        }
        if (/\s/.test(text[i])) break;
    }

    if (atPos >= 0) {
        const query = text.substring(atPos + 1, cursorPos);
        mentionState.active = true;
        mentionState.startPos = atPos;
        mentionState.query = query.toLowerCase();
        mentionState.activeIndex = 0;
        populateMentionDropdown();
    } else {
        closeMentionDropdown();
    }
}

function populateMentionDropdown() {
    const dropdown = document.getElementById('mentionDropdown');

    // Gather all library items
    const allItems = [];
    for (const char of library.characters) {
        allItems.push({ id: char.id, name: char.name, type: 'characters', icon: '\u{1F464}', label: 'Character' });
    }
    for (const elem of library.elements) {
        allItems.push({ id: elem.id, name: elem.name, type: 'elements', icon: '\u{1F3A8}', label: elem.type || 'Element' });
    }
    for (const style of library.styles) {
        allItems.push({ id: style.id, name: style.name, type: 'styles', icon: '\u{2728}', label: 'Style' });
    }
    for (const tmpl of library.prompts) {
        allItems.push({ id: tmpl.id, name: tmpl.name, type: 'prompts', icon: '\u{1F4DD}', label: 'Template' });
    }

    // Filter by query
    const q = mentionState.query;
    mentionState.items = q
        ? allItems.filter(item => item.name.toLowerCase().includes(q))
        : allItems;

    if (mentionState.items.length === 0) {
        document.getElementById('mentionList').innerHTML =
            '<div style="padding:12px;color:var(--text-dim);text-align:center;font-size:0.85rem;">No items found</div>';
        dropdown.style.display = 'block';
        return;
    }

    mentionState.activeIndex = Math.min(mentionState.activeIndex, mentionState.items.length - 1);
    renderMentionItems();
    dropdown.style.display = 'block';
}

function renderMentionItems() {
    const list = document.getElementById('mentionList');
    list.innerHTML = mentionState.items.map((item, i) => {
        // Show thumbnail for characters/elements if available
        const thumbSrc = item.type === 'characters'
            ? library.getCharacter(item.id)?.referenceImages?.[0]
            : item.type === 'elements'
            ? library.getElement(item.id)?.thumbnail
            : item.type === 'styles'
            ? library.getStyle(item.id)?.thumbnail
            : null;
        const iconContent = thumbSrc
            ? `<img src="${thumbSrc}" alt="${item.name}">`
            : item.icon;
        return `
            <div class="mention-item ${i === mentionState.activeIndex ? 'active' : ''}" data-index="${i}">
                <span class="mention-item-icon">${iconContent}</span>
                <div class="mention-item-info">
                    <div class="mention-item-name">${item.name}</div>
                    <div class="mention-item-type">${item.label}</div>
                </div>
            </div>
        `;
    }).join('');

    list.querySelectorAll('.mention-item').forEach(el => {
        el.addEventListener('click', () => {
            selectMentionItem(mentionState.items[parseInt(el.dataset.index)]);
        });
        el.addEventListener('mouseenter', () => {
            mentionState.activeIndex = parseInt(el.dataset.index);
            renderMentionItems();
        });
    });

    // Scroll active item into view
    const activeEl = list.querySelector('.mention-item.active');
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
}

function selectMentionItem(mentionItem) {
    const textarea = document.getElementById('promptInput');
    const text = textarea.value;

    // Replace @query with @Name + trailing space
    const before = text.substring(0, mentionState.startPos);
    const after = text.substring(textarea.selectionStart);
    const insertText = `@${mentionItem.name} `;

    textarea.value = before + insertText + after;

    // Place cursor after inserted text
    const newPos = mentionState.startPos + insertText.length;
    textarea.selectionStart = textarea.selectionEnd = newPos;

    // Auto-select the item in the library
    if (!library.isSelected(mentionItem.type, mentionItem.id)) {
        library.toggleSelect(mentionItem.type, mentionItem.id);
        renderAllLibraryItems();
        updateSelectedChips();
    }

    closeMentionDropdown();
    textarea.focus();
    autoResizeTextarea();
}

function closeMentionDropdown() {
    mentionState.active = false;
    mentionState.query = '';
    mentionState.activeIndex = 0;
    mentionState.items = [];
    document.getElementById('mentionDropdown').style.display = 'none';
}

// === Start ===
document.addEventListener('DOMContentLoaded', init);

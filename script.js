/**
 * PDF Workbench - Professional Document Composition Tool
 * Dependencies: PDF.js, jsPDF, Sortable.js
 */

const pdfjsLib = window['pdfjs-dist/build/pdf'];
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';

/* ════════════════════════════════════════════════════════════
   STATE MANAGEMENT
   ════════════════════════════════════════════════════════════ */

const APP_STATE = {
    items: [],
    stagedFiles: [],
    isRearrangeMode: false,
    sortableInstance: null
};

/* ════════════════════════════════════════════════════════════
   SUPPORTED FILE TYPES
   ════════════════════════════════════════════════════════════ */

const SUPPORTED_TYPES = {
    pdf: ['application/pdf'],
    text: ['text/plain', 'text/html', 'text/css', 'text/javascript', 'text/xml', 'text/csv', 'text/markdown'],
    image: [
        'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 
        'image/tiff', 'image/svg+xml', 'image/x-icon', 'image/vnd.adobe.photoshop'
    ]
};

const ACCEPTED_EXTENSIONS = [
    // PDF
    '.pdf',
    // Text
    '.txt', '.text', '.log', '.csv', '.html', '.htm', '.xml', '.json', '.md', '.markdown', '.rtf',
    // Images
    '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.tiff', '.tif', '.svg', '.ico', '.psd',
    // Documents (can be viewed as images if converted)
    '.doc', '.docx'
];

/* ════════════════════════════════════════════════════════════
   INITIALIZATION
   ════════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', () => {
    initializeDOM();
    attachEventListeners();
    createGlobalPreviewBox();
    createModalStyles();
});

function initializeDOM() {
    // Enhance file input trigger
    const fileInputTrigger = document.getElementById('fileInput-trigger');
    const fileInput = document.getElementById('fileInput');
    
    if (fileInputTrigger && fileInput) {
        fileInputTrigger.addEventListener('click', () => fileInput.click());
        // Update accept attribute dynamically
        updateFileInputAccept(fileInput);
    }
}

function updateFileInputAccept(fileInput) {
    const accept = [
        ...SUPPORTED_TYPES.pdf,
        ...SUPPORTED_TYPES.text,
        ...SUPPORTED_TYPES.image,
        ...ACCEPTED_EXTENSIONS
    ].join(',');
    
    fileInput.setAttribute('accept', accept);
}

function attachEventListeners() {
    // File handling
    document.getElementById('fileInput')?.addEventListener('change', handleFileSelection);
    
    // Staging area
    document.getElementById('addBtn')?.addEventListener('click', commitStagedFiles);
    
    // View controls
    document.getElementById('toggleViewBtn')?.addEventListener('click', toggleView);
    
    // Export/Import
    document.getElementById('exportPdfBtn')?.addEventListener('click', exportPDF);
    document.getElementById('saveJsonBtn')?.addEventListener('click', exportJSON);
    document.getElementById('loadJsonBtn')?.addEventListener('click', () => {
        document.getElementById('importJson').click();
    });
    document.getElementById('importJson')?.addEventListener('change', importJSON);
    
    // Header collapse
    const header = document.getElementById('main-header');
    const collapseBtn = document.getElementById('collapseToggle');
    
    if (collapseBtn && header) {
        collapseBtn.addEventListener('click', (e) => {
            e.preventDefault();
            header.classList.toggle('collapsed');
        });
    }
}

function createGlobalPreviewBox() {
    if (!document.getElementById('global-preview-box')) {
        const box = document.createElement('div');
        box.id = 'global-preview-box';
        box.className = 'global-preview-box';
        document.body.appendChild(box);
    }
}

/* ════════════════════════════════════════════════════════════
   MODAL/POPUP SYSTEM
   ════════════════════════════════════════════════════════════ */

function createModalStyles() {
    const styleId = 'modal-styles';
    if (document.getElementById(styleId)) return;
    
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
        /* Modal Overlay */
        .modal-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.5);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 9999;
            backdrop-filter: blur(2px);
            opacity: 0;
            visibility: hidden;
            transition: opacity 200ms ease, visibility 200ms ease;
        }

        .modal-overlay.active {
            opacity: 1;
            visibility: visible;
        }

        /* Modal Container */
        .modal-container {
            position: relative;
            background: white;
            border-radius: 12px;
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
            padding: 32px;
            max-width: 420px;
            width: 90%;
            transform: scale(0.95);
            transition: transform 200ms cubic-bezier(0.4, 0, 0.2, 1);
            animation: modalSlideIn 250ms cubic-bezier(0.4, 0, 0.2, 1);
        }

        .modal-overlay.active .modal-container {
            transform: scale(1);
        }

        @keyframes modalSlideIn {
            from {
                transform: scale(0.95) translateY(-20px);
                opacity: 0;
            }
            to {
                transform: scale(1) translateY(0);
                opacity: 1;
            }
        }

        /* Modal Content */
        .modal-icon {
            width: 56px;
            height: 56px;
            border-radius: 50%;
            background: #fef3c7;
            display: flex;
            align-items: center;
            justify-content: center;
            margin: 0 auto 16px;
            font-size: 28px;
        }

        .modal-icon.danger {
            background: #fee2e2;
            color: #dc2626;
        }

        .modal-icon.warning {
            background: #fef3c7;
            color: #d97706;
        }

        .modal-icon.success {
            background: #dcfce7;
            color: #16a34a;
        }

        .modal-icon.info {
            background: #dbeafe;
            color: #0284c7;
        }

        .modal-title {
            font-size: 18px;
            font-weight: 600;
            color: #1a1a1a;
            text-align: center;
            margin: 0 0 12px 0;
        }

        .modal-message {
            font-size: 14px;
            color: #666666;
            text-align: center;
            margin: 0 0 24px 0;
            line-height: 1.6;
        }

        .modal-message strong {
            color: #1a1a1a;
            font-weight: 600;
        }

        /* Modal Actions */
        .modal-actions {
            display: flex;
            gap: 12px;
            justify-content: center;
        }

        .modal-btn {
            padding: 10px 20px;
            font-size: 14px;
            font-weight: 500;
            border: none;
            border-radius: 6px;
            cursor: pointer;
            transition: all 150ms ease;
            flex: 1;
            max-width: 160px;
        }

        .modal-btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        }

        .modal-btn:active {
            transform: translateY(0);
        }

        .modal-btn-primary {
            background: #3b82f6;
            color: white;
            border: 1px solid #3b82f6;
        }

        .modal-btn-primary:hover {
            background: #2563eb;
            border-color: #2563eb;
        }

        .modal-btn-secondary {
            background: #f3f4f6;
            color: #1a1a1a;
            border: 1px solid #e5e7eb;
        }

        .modal-btn-secondary:hover {
            background: #e5e7eb;
            border-color: #d1d5db;
        }

        .modal-btn-danger {
            background: #ef4444;
            color: white;
            border: 1px solid #ef4444;
        }

        .modal-btn-danger:hover {
            background: #dc2626;
            border-color: #dc2626;
        }

        .modal-btn-success {
            background: #10b981;
            color: white;
            border: 1px solid #10b981;
        }

        .modal-btn-success:hover {
            background: #059669;
            border-color: #059669;
        }

        /* Close Button */
        .modal-close {
            position: absolute;
            top: 16px;
            right: 16px;
            width: 32px;
            height: 32px;
            border: none;
            background: transparent;
            cursor: pointer;
            color: #999999;
            font-size: 24px;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 6px;
            transition: all 150ms ease;
        }

        .modal-close:hover {
            background: #f3f4f6;
            color: #1a1a1a;
        }
    `;
    document.head.appendChild(style);
}

/**
 * Show a confirmation modal dialog
 * @param {Object} options - Modal options
 * @param {string} options.title - Modal title
 * @param {string} options.message - Modal message
 * @param {string} options.type - Modal type: 'danger', 'warning', 'success', 'info'
 * @param {string} options.confirmText - Confirm button text
 * @param {string} options.cancelText - Cancel button text
 * @param {Function} options.onConfirm - Callback when confirmed
 * @param {Function} options.onCancel - Callback when cancelled
 */
function showConfirmModal(options) {
    const {
        title = 'Confirm Action',
        message = 'Are you sure?',
        type = 'warning',
        confirmText = 'Confirm',
        cancelText = 'Cancel',
        onConfirm = () => {},
        onCancel = () => {}
    } = options;

    // Create overlay
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';

    // Create modal container
    const modal = document.createElement('div');
    modal.className = 'modal-container';

    // Create close button
    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close';
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => closeModal());

    // Create icon
    const iconMap = {
        danger: '⚠️',
        warning: '⚠️',
        success: '✓',
        info: 'ℹ'
    };

    const icon = document.createElement('div');
    icon.className = `modal-icon ${type}`;
    icon.textContent = iconMap[type] || iconMap.warning;

    // Create title
    const titleEl = document.createElement('h2');
    titleEl.className = 'modal-title';
    titleEl.textContent = title;

    // Create message
    const messageEl = document.createElement('p');
    messageEl.className = 'modal-message';
    messageEl.innerHTML = message;

    // Create actions
    const actions = document.createElement('div');
    actions.className = 'modal-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'modal-btn modal-btn-secondary';
    cancelBtn.textContent = cancelText;
    cancelBtn.addEventListener('click', () => {
        closeModal();
        onCancel();
    });

    const confirmBtn = document.createElement('button');
    const confirmBtnClass = type === 'danger' ? 'modal-btn-danger' : type === 'success' ? 'modal-btn-success' : 'modal-btn-primary';
    confirmBtn.className = `modal-btn ${confirmBtnClass}`;
    confirmBtn.textContent = confirmText;
    confirmBtn.addEventListener('click', () => {
        closeModal();
        onConfirm();
    });

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);

    // Assemble modal
    modal.appendChild(closeBtn);
    modal.appendChild(icon);
    modal.appendChild(titleEl);
    modal.appendChild(messageEl);
    modal.appendChild(actions);
    overlay.appendChild(modal);

    // Add to DOM
    document.body.appendChild(overlay);

    // Show modal
    setTimeout(() => overlay.classList.add('active'), 10);

    // Close function
    function closeModal() {
        overlay.classList.remove('active');
        setTimeout(() => {
            overlay.remove();
        }, 200);
    }

    // Handle escape key
    const escapeHandler = (e) => {
        if (e.key === 'Escape') {
            closeModal();
            document.removeEventListener('keydown', escapeHandler);
            onCancel();
        }
    };
    document.addEventListener('keydown', escapeHandler);

    // Handle overlay click
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
            closeModal();
            document.removeEventListener('keydown', escapeHandler);
            onCancel();
        }
    });
}

/* ════════════════════════════════════════════════════════════
   FILE HANDLING
   ════════════════════════════════════════════════════════════ */

async function handleFileSelection(e) {
    const files = Array.from(e.target.files);
    
    for (const file of files) {
        const cleanName = sanitizeFilename(file.name);
        const fileType = getFileType(file);
        
        try {
            if (fileType === 'pdf') {
                await processPDF(file, cleanName);
            } else if (fileType === 'text') {
                await processTextFile(file, cleanName);
            } else if (fileType === 'image') {
                await processImageFile(file, cleanName);
            } else {
                // Try to handle as image if it looks like one
                await processImageFile(file, cleanName);
            }
        } catch (err) {
            console.error(`Error processing ${cleanName}:`, err);
            showNotification(`Failed to process ${cleanName}`, 'error');
        }
    }
    
    e.target.value = '';
}

/**
 * Determine file type based on MIME type and extension
 */
function getFileType(file) {
    const mimeType = file.type.toLowerCase();
    const filename = file.name.toLowerCase();
    
    // Check MIME type first
    if (SUPPORTED_TYPES.pdf.includes(mimeType)) {
        return 'pdf';
    }
    
    if (SUPPORTED_TYPES.text.some(type => mimeType.includes(type))) {
        return 'text';
    }
    
    if (SUPPORTED_TYPES.image.some(type => mimeType.includes(type))) {
        return 'image';
    }
    
    // Fallback to extension checking
    const extension = filename.substring(filename.lastIndexOf('.')).toLowerCase();
    
    if (['.pdf'].includes(extension)) {
        return 'pdf';
    }
    
    if (['.txt', '.text', '.log', '.csv', '.html', '.htm', '.xml', '.json', '.md', '.markdown', '.rtf', '.js', '.css'].includes(extension)) {
        return 'text';
    }
    
    if (['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.tiff', '.tif', '.svg', '.ico', '.psd'].includes(extension)) {
        return 'image';
    }
    
    // Default to image for unknown types (try as image)
    return 'image';
}

function sanitizeFilename(filename) {
    return filename.replace(/\.[^/.]+$/, '').trim();
}

/**
 * Process PDF files and extract pages as images
 */
async function processPDF(file, baseName) {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 3.0 });
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            
            // White background
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            await page.render({ canvasContext: ctx, viewport }).promise;
            
            const pageLabel = pdf.numPages > 1 ? ` (P${i})` : '';
            
            APP_STATE.stagedFiles.push({
                name: `${baseName}${pageLabel}`,
                type: 'image/png',
                data: canvas.toDataURL('image/png')
            });
        }
        
        renderStaging();
        showNotification(`Processed ${pdf.numPages} page(s) from PDF`, 'success');
    } catch (err) {
        console.error('PDF processing error:', err);
        showNotification('Failed to process PDF file', 'error');
        throw err;
    }
}

/**
 * Process text files and split into pages
 */
async function processTextFile(file, baseName) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        
        reader.onload = (ev) => {
            try {
                const rawText = ev.target.result.trim();
                const pages = paginateText(rawText);
                
                pages.forEach((pageText, idx) => {
                    const pageLabel = pages.length > 1 ? ` (P${idx + 1})` : '';
                    
                    APP_STATE.stagedFiles.push({
                        name: `${baseName}${pageLabel}`,
                        type: 'text/plain',
                        data: pageText
                    });
                });
                
                renderStaging();
                showNotification(`Loaded text file as ${pages.length} page(s)`, 'success');
                resolve();
            } catch (err) {
                reject(err);
            }
        };
        
        reader.onerror = () => {
            showNotification('Failed to read text file', 'error');
            reject(new Error('Failed to read file'));
        };
        
        reader.readAsText(file);
    });
}

/**
 * Process image files (all formats including SVG)
 */
async function processImageFile(file, baseName) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        
        reader.onload = (ev) => {
            try {
                // For SVG files, we need to handle them specially
                if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
                    // SVG files are stored as data URLs but with proper type
                    APP_STATE.stagedFiles.push({
                        name: baseName,
                        type: file.type || 'image/svg+xml',
                        data: ev.target.result
                    });
                } else {
                    // All other image formats
                    APP_STATE.stagedFiles.push({
                        name: baseName,
                        type: file.type || 'image/png',
                        data: ev.target.result
                    });
                }
                
                renderStaging();
                showNotification(`Loaded image: ${baseName}`, 'success');
                resolve();
            } catch (err) {
                reject(err);
            }
        };
        
        reader.onerror = () => {
            showNotification('Failed to read image file', 'error');
            reject(new Error('Failed to read file'));
        };
        
        reader.readAsDataURL(file);
    });
}

/**
 * Split text content into page-sized chunks
 * ~2800 characters per A4 page with standard formatting
 */
function paginateText(rawText) {
    const CHARS_PER_PAGE = 2800;
    const pages = [];
    let currentPage = '';
    const paragraphs = rawText.split('\n\n');
    
    for (const paragraph of paragraphs) {
        const lines = paragraph.split('\n');
        
        for (const line of lines) {
            const testContent = currentPage + (currentPage ? '\n\n' : '') + line;
            
            if (testContent.length > CHARS_PER_PAGE && currentPage.length > 0) {
                pages.push(currentPage.trim());
                currentPage = line;
            } else {
                currentPage = currentPage ? currentPage + '\n\n' + line : line;
            }
        }
    }
    
    if (currentPage.trim().length > 0) {
        pages.push(currentPage.trim());
    }
    
    return pages.length > 0 ? pages : [''];
}

/* ════════════════════════════════════════════════════════════
   STAGING AREA RENDERING
   ════════════════════════════════════════════════════════════ */

function renderStaging() {
    const area = document.getElementById('staging-area');
    const previewBox = document.getElementById('global-preview-box');
    
    if (!area) return;
    
    if (APP_STATE.stagedFiles.length === 0) {
        area.innerHTML = `
            <span class="placeholder-text">
                <i class="fas fa-inbox"></i> Select files to begin...
            </span>
        `;
        return;
    }
    
    area.innerHTML = '';
    
    APP_STATE.stagedFiles.forEach((file, index) => {
        const isImage = isImageFile(file.type);
        const stageItem = createStageItem(file, index, isImage, previewBox);
        area.appendChild(stageItem);
    });
}

/**
 * Check if a file type is an image
 */
function isImageFile(type) {
    return type.startsWith('image/');
}

function createStageItem(file, index, isImage, previewBox) {
    const container = document.createElement('div');
    container.className = 'stage-item';
    container.title = file.name;
    
    const wrapper = document.createElement('div');
    wrapper.className = 'stage-thumb-wrapper';
    
    if (isImage) {
        const img = document.createElement('img');
        img.src = file.data;
        img.alt = file.name;
        img.onload = () => {
            // Image loaded successfully
        };
        img.onerror = () => {
            // Fallback to icon if image fails to load
            img.style.display = 'none';
            const icon = document.createElement('i');
            icon.className = 'fas fa-image';
            wrapper.appendChild(icon);
        };
        wrapper.appendChild(img);
    } else {
        const icon = document.createElement('i');
        icon.className = 'fas fa-file-lines';
        wrapper.appendChild(icon);
    }
    
    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-stage';
    removeBtn.title = 'Remove';
    removeBtn.innerHTML = '<i class="fas fa-times"></i>';
    removeBtn.addEventListener('click', (e) => removeStaged(e, index, file.name));
    wrapper.appendChild(removeBtn);
    
    container.appendChild(wrapper);
    
    // Preview on hover for images
    if (isImage) {
        container.addEventListener('mouseenter', () => {
            previewBox.innerHTML = `<img src="${file.data}" alt="${file.name}" style="max-width: 100%; max-height: 100%; object-fit: contain;">`;
            previewBox.style.display = 'block';
        });
        
        container.addEventListener('mousemove', (e) => {
            previewBox.style.left = (e.clientX + 15) + 'px';
            previewBox.style.top = (e.clientY + 15) + 'px';
        });
        
        container.addEventListener('mouseleave', () => {
            previewBox.style.display = 'none';
        });
    }
    
    return container;
}

function removeStaged(e, index, filename) {
    e.stopPropagation();
    
    showConfirmModal({
        title: 'Remove File',
        message: `Are you sure you want to remove <strong>"${filename}"</strong> from the staging area?`,
        type: 'danger',
        confirmText: 'Remove',
        cancelText: 'Cancel',
        onConfirm: () => {
            document.getElementById('global-preview-box').style.display = 'none';
            APP_STATE.stagedFiles.splice(index, 1);
            renderStaging();
            showNotification('File removed from staging', 'info');
        },
        onCancel: () => {
            // User cancelled, do nothing
        }
    });
}

function commitStagedFiles() {
    if (APP_STATE.stagedFiles.length === 0) {
        showNotification('No files to add', 'info');
        return;
    }
    
    const newItems = APP_STATE.stagedFiles.map(file => ({
        title: file.name,
        content: file.data,
        type: isImageFile(file.type) ? 'image' : 'text'
    }));
    
    APP_STATE.items = [...APP_STATE.items, ...newItems];
    APP_STATE.stagedFiles = [];
    
    renderStaging();
    renderPreview();
    showNotification(`Added ${newItems.length} item(s) to project`, 'success');
}

/* ════════════════════════════════════════════════════════════
   PREVIEW RENDERING
   ════════════════════════════════════════════════════════════ */

function renderPreview() {
    const container = document.getElementById('preview-container');
    
    if (!container) return;
    
    // Update grid mode
    container.classList.toggle('rearrange-grid', APP_STATE.isRearrangeMode);
    
    if (APP_STATE.items.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-inbox"></i>
                <h2>Your project is empty</h2>
                <p>Import files and click <strong>Add</strong> to begin composing your document.</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = '';
    
    APP_STATE.items.forEach((item, index) => {
        const page = createPageCard(item, index);
        container.appendChild(page);
    });
    
    initSortable();
}

function createPageCard(item, index) {
    const page = document.createElement('div');
    page.className = 'pdf-page';
    page.dataset.index = index;
    
    // Header
    const header = document.createElement('div');
    header.className = 'page-header';
    
    const dragHandle = document.createElement('div');
    dragHandle.className = 'drag-handle';
    dragHandle.title = 'Drag to reorder';
    dragHandle.innerHTML = '<i class="fas fa-grip-vertical"></i>';
    header.appendChild(dragHandle);
    
    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'title-edit';
    titleInput.value = item.title;
    titleInput.placeholder = 'Untitled';
    titleInput.addEventListener('input', (e) => {
        APP_STATE.items[index].title = e.target.value;
    });
    header.appendChild(titleInput);
    
    const actions = document.createElement('div');
    actions.className = 'page-actions';
    
    const btnUp = document.createElement('button');
    btnUp.className = 'btn btn-secondary';
    btnUp.title = 'Move up';
    btnUp.innerHTML = '<i class="fas fa-chevron-up"></i>';
    btnUp.addEventListener('click', () => moveItem(index, -1));
    actions.appendChild(btnUp);
    
    const btnDown = document.createElement('button');
    btnDown.className = 'btn btn-secondary';
    btnDown.title = 'Move down';
    btnDown.innerHTML = '<i class="fas fa-chevron-down"></i>';
    btnDown.addEventListener('click', () => moveItem(index, 1));
    actions.appendChild(btnDown);
    
    const btnDelete = document.createElement('button');
    btnDelete.className = 'btn btn-secondary';
    btnDelete.style.color = 'var(--color-danger)';
    btnDelete.title = 'Delete';
    btnDelete.innerHTML = '<i class="fas fa-trash"></i>';
    btnDelete.addEventListener('click', () => removeItemWithConfirm(index, item.title));
    actions.appendChild(btnDelete);
    
    header.appendChild(actions);
    page.appendChild(header);
    
    // Content
    const content = document.createElement('div');
    content.className = 'pdf-item';
    
    if (item.type === 'image') {
        const img = document.createElement('img');
        img.src = item.content;
        img.alt = item.title;
        img.style.maxWidth = '100%';
        img.style.maxHeight = '100%';
        img.style.objectFit = 'contain';
        content.appendChild(img);
    } else {
        const textDiv = document.createElement('div');
        textDiv.className = 'pdf-item-text';
        textDiv.textContent = item.content;
        content.appendChild(textDiv);
    }
    
    page.appendChild(content);
    
    return page;
}

function toggleView() {
    APP_STATE.isRearrangeMode = !APP_STATE.isRearrangeMode;
    const btn = document.getElementById('toggleViewBtn');
    
    if (APP_STATE.isRearrangeMode) {
        btn.innerHTML = '<i class="fas fa-list"></i>';
        btn.title = 'Switch to standard view';
    } else {
        btn.innerHTML = '<i class="fas fa-th-large"></i>';
        btn.title = 'Switch to grid view';
    }
    
    renderPreview();
}

/* ════════════════════════════════════════════════════════════
   ITEM MANAGEMENT
   ════════════════════════════════════════════════════════════ */

function removeItemWithConfirm(index, title) {
    showConfirmModal({
        title: 'Remove Item',
        message: `Are you sure you want to remove <strong>"${title}"</strong> from your document? This action cannot be undone.`,
        type: 'danger',
        confirmText: 'Remove',
        cancelText: 'Cancel',
        onConfirm: () => {
            removeItem(index);
        },
        onCancel: () => {
            // User cancelled, do nothing
        }
    });
}

function removeItem(index) {
    APP_STATE.items.splice(index, 1);
    renderPreview();
    showNotification('Item removed from document', 'info');
}

function moveItem(index, direction) {
    const newIndex = index + direction;
    
    if (newIndex < 0 || newIndex >= APP_STATE.items.length) {
        return;
    }
    
    [APP_STATE.items[index], APP_STATE.items[newIndex]] = [
        APP_STATE.items[newIndex],
        APP_STATE.items[index]
    ];
    
    renderPreview();
}

function initSortable() {
    const container = document.getElementById('preview-container');
    
    if (!container) return;
    
    if (APP_STATE.sortableInstance) {
        APP_STATE.sortableInstance.destroy();
    }
    
    APP_STATE.sortableInstance = new Sortable(container, {
        animation: 200,
        handle: '.drag-handle',
        ghostClass: 'sortable-ghost',
        onEnd: (evt) => {
            const movedItem = APP_STATE.items.splice(evt.oldIndex, 1)[0];
            APP_STATE.items.splice(evt.newIndex, 0, movedItem);
        }
    });
}

/* ════════════════════════════════════════════════════════════
   EXPORT FUNCTIONS
   ════════════════════════════════════════════════════════════ */

async function exportPDF() {
    if (APP_STATE.items.length === 0) {
        showNotification('No items to export', 'info');
        return;
    }
    
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    
    for (let i = 0; i < APP_STATE.items.length; i++) {
        if (i > 0) doc.addPage();
        
        const item = APP_STATE.items[i];
        const hasTitle = item.title && item.title.trim().length > 0;
        
        // Add title
        if (hasTitle) {
            doc.setFontSize(14);
            doc.setTextColor(51, 51, 51);
            doc.setFont(undefined, 'bold');
            
            const titleLines = doc.splitTextToSize(item.title, pageWidth - 20);
            doc.text(titleLines, pageWidth / 2, 15, { align: 'center' });
        }
        
        if (item.type === 'image') {
            await addImageToPage(doc, item, pageWidth, pageHeight, hasTitle);
        } else {
            addTextToPage(doc, item, pageWidth, pageHeight, hasTitle);
        }
    }
    
    doc.save('PDF_Workbench_Export.pdf');
    showNotification('PDF exported successfully', 'success');
}

async function addImageToPage(doc, item, pageWidth, pageHeight, hasTitle) {
    return new Promise(resolve => {
        const img = new Image();
        
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0);
                
                const imgData = canvas.toDataURL('image/png');
                const ratio = img.width / img.height;
                
                const margin = 10;
                const topMargin = hasTitle ? 35 : margin;
                const availableHeight = pageHeight - topMargin - margin;
                
                let imgWidth = pageWidth - (margin * 2);
                let imgHeight = imgWidth / ratio;
                
                if (imgHeight > availableHeight) {
                    imgHeight = availableHeight;
                    imgWidth = imgHeight * ratio;
                }
                
                const x = (pageWidth - imgWidth) / 2;
                const y = topMargin + (availableHeight - imgHeight) / 2;
                
                doc.addImage(imgData, 'PNG', x, y, imgWidth, imgHeight);
                resolve();
            } catch (err) {
                console.error('Error adding image to PDF:', err);
                resolve();
            }
        };
        
        img.onerror = () => {
            showNotification('Failed to process image for PDF', 'error');
            resolve();
        };
        
        img.src = item.content;
    });
}

function addTextToPage(doc, item, pageWidth, pageHeight, hasTitle) {
    doc.setFontSize(11);
    doc.setTextColor(30, 30, 30);
    doc.setFont(undefined, 'normal');
    
    const lines = doc.splitTextToSize(item.content, pageWidth - 20);
    const lineHeight = 5;
    let yPosition = hasTitle ? 40 : 15;
    const margin = 10;
    
    for (let i = 0; i < lines.length; i++) {
        if (yPosition + lineHeight > pageHeight - margin) {
            doc.addPage();
            yPosition = margin;
            
            if (hasTitle) {
                doc.setFontSize(10);
                doc.setTextColor(150, 150, 150);
                doc.setFont(undefined, 'italic');
                doc.text(`${item.title} (continued)`, pageWidth / 2, 10, { align: 'center' });
                
                doc.setFontSize(11);
                doc.setTextColor(30, 30, 30);
                doc.setFont(undefined, 'normal');
                yPosition = 20;
            }
        }
        
        doc.text(lines[i], margin, yPosition);
        yPosition += lineHeight;
    }
}

function exportJSON() {
    if (APP_STATE.items.length === 0) {
        showNotification('No items to save', 'info');
        return;
    }
    
    const projectData = {
        version: '1.0',
        exportDate: new Date().toISOString(),
        itemCount: APP_STATE.items.length,
        items: APP_STATE.items
    };
    
    const blob = new Blob([JSON.stringify(projectData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PDF_Workbench_Project_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    
    showNotification('Project saved successfully', 'success');
}

function importJSON(e) {
    const file = e.target.files[0];
    
    if (!file) return;
    
    const reader = new FileReader();
    
    reader.onload = (ev) => {
        try {
            const data = JSON.parse(ev.target.result);
            
            // Validate structure
            if (!data.items || !Array.isArray(data.items)) {
                throw new Error('Invalid project format');
            }
            
            APP_STATE.items = data.items;
            renderPreview();
            showNotification(`Loaded project with ${data.items.length} item(s)`, 'success');
        } catch (err) {
            console.error('Import error:', err);
            showNotification('Failed to import project: Invalid format', 'error');
        }
    };
    
    reader.onerror = () => {
        showNotification('Failed to read file', 'error');
    };
    
    reader.readAsText(file);
    e.target.value = '';
}

/* ════════════════════════════════════════════════════════════
   UTILITY FUNCTIONS
   ════════════════════════════════════════════════════════════ */

function showNotification(message, type = 'info') {
    // Create a simple notification
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        padding: 12px 20px;
        background: ${getNotificationColor(type)};
        color: white;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        z-index: 9999;
        animation: slideIn 0.3s ease-out;
        max-width: 400px;
    `;
    
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease-out forwards';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

function getNotificationColor(type) {
    const colors = {
        success: '#10b981',
        error: '#ef4444',
        info: '#3b82f6',
        warning: '#f59e0b'
    };
    return colors[type] || colors.info;
}

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(400px);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(400px);
            opacity: 0;
        }
    }
    
    .sortable-ghost {
        opacity: 0.5;
        background: #f3f4f6;
    }
`;
document.head.appendChild(style);
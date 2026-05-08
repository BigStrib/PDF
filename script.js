/**
 * Project: PDF Workbench
 * Dependencies: PDF.js, jsPDF, Sortable.js
 */

const pdfjsLib = window['pdfjs-dist/build/pdf'];
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';

let items = [];
let stagedFiles = [];
let isRearrangeMode = false;
let sortableInstance = null;

document.addEventListener('DOMContentLoaded', () => {
    const header = document.getElementById('main-header');
    const toggleBtn = document.getElementById('collapseToggle');

    // Create Global Preview Box for hovering over thumbnails
    if (!document.getElementById('global-preview-box')) {
        const box = document.createElement('div');
        box.id = 'global-preview-box';
        document.body.appendChild(box);
    }

    // Header Collapse Logic
    if (toggleBtn && header) {
        toggleBtn.addEventListener('click', (e) => {
            e.preventDefault();
            header.classList.toggle('collapsed');
        });
    }

    // UI Listeners
    document.getElementById('fileInput')?.addEventListener('change', handleFileSelection);
    document.getElementById('addBtn')?.addEventListener('click', commitStagedFiles);
    document.getElementById('toggleViewBtn')?.addEventListener('click', toggleView);
    document.getElementById('exportPdfBtn')?.addEventListener('click', exportPDF);
    document.getElementById('saveJsonBtn')?.addEventListener('click', exportJSON);
    document.getElementById('loadJsonBtn')?.addEventListener('click', () => document.getElementById('importJson').click());
    document.getElementById('importJson')?.addEventListener('change', importJSON);
});

/**
 * FILE HANDLING
 */

async function handleFileSelection(e) {
    const files = Array.from(e.target.files);
    for (const file of files) {
        const cleanName = file.name.replace(/\.[^/.]+$/, "");
        if (file.type === "application/pdf") {
            await processPDF(file, cleanName);
        } else {
            const reader = new FileReader();
            reader.onload = (ev) => {
                stagedFiles.push({ name: cleanName, type: file.type, data: ev.target.result });
                renderStaging();
            };
            if (file.type.includes('text')) reader.readAsText(file);
            else reader.readAsDataURL(file);
        }
    }
    e.target.value = ''; // Reset input
}

async function processPDF(file, baseName) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    
    for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        // Scale 3.0 provides high-res images to avoid blurriness
        const viewport = page.getViewport({ scale: 3.0 });
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        // Force white background (prevents black background bug)
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport: viewport }).promise;
        
        stagedFiles.push({ 
            name: `${baseName} (P${i})`, 
            type: 'image/png', 
            data: canvas.toDataURL('image/png') 
        });
        renderStaging();
    }
}

/**
 * RENDERING LOGIC
 */

function renderStaging() {
    const area = document.getElementById('staging-area');
    const previewBox = document.getElementById('global-preview-box');
    if (!area) return;
    
    area.innerHTML = stagedFiles.length ? '' : '<span class="placeholder-text">Select files to begin...</span>';
    
    stagedFiles.forEach((f, i) => {
        const div = document.createElement('div');
        div.className = 'stage-item';
        const isImg = f.type.includes('image');
        
        div.innerHTML = `
            <div class="stage-thumb-wrapper">
                ${isImg ? `<img src="${f.data}">` : '<i class="fas fa-file-alt"></i>'}
                <button class="remove-stage" onclick="removeStaged(event, ${i})"><i class="fas fa-times"></i></button>
            </div>
        `;

        if (isImg) {
            div.onmouseenter = () => {
                previewBox.innerHTML = `<img src="${f.data}">`;
                previewBox.style.display = 'block';
            };
            div.onmousemove = (e) => {
                previewBox.style.left = (e.clientX + 15) + 'px';
                previewBox.style.top = (e.clientY + 15) + 'px';
            };
            div.onmouseleave = () => { previewBox.style.display = 'none'; };
        }
        area.appendChild(div);
    });
}

function removeStaged(e, idx) { 
    e.stopPropagation();
    document.getElementById('global-preview-box').style.display = 'none';
    stagedFiles.splice(idx, 1); 
    renderStaging(); 
}

function commitStagedFiles() {
    if (!stagedFiles.length) return;
    items = [...items, ...stagedFiles.map(f => ({ 
        title: f.name, 
        content: f.data, 
        type: f.type.includes('text') ? 'text' : 'image' 
    }))];
    stagedFiles = [];
    renderStaging();
    renderPreview();
}

function toggleView() {
    isRearrangeMode = !isRearrangeMode;
    const btn = document.getElementById('toggleViewBtn');
    btn.innerHTML = isRearrangeMode ? '<i class="fas fa-list"></i>' : '<i class="fas fa-th-large"></i>';
    renderPreview();
}

function renderPreview() {
    const container = document.getElementById('preview-container');
    if (!container) return;
    
    isRearrangeMode ? container.classList.add('rearrange-grid') : container.classList.remove('rearrange-grid');
    container.innerHTML = items.length ? '' : '<div class="empty-state">Project is empty.</div>';

    items.forEach((item, index) => {
        const page = document.createElement('div');
        page.className = 'pdf-page';
        page.innerHTML = `
            <div class="drag-handle"><i class="fas fa-grip-lines"></i></div>
            <input type="text" value="${item.title}" class="title-edit" 
                   oninput="items[${index}].title=this.value">
            <div class="pdf-item">
                ${item.type === 'image' ? `<img src="${item.content}">` : `<div style="padding:20px;">${item.content}</div>`}
            </div>
            <div class="item-tools">
                <button class="btn-secondary" onclick="moveItem(${index}, -1)"><i class="fas fa-chevron-up"></i></button>
                <button class="btn-secondary" onclick="moveItem(${index}, 1)"><i class="fas fa-chevron-down"></i></button>
                <button class="btn-del" onclick="removeItem(${index})"><i class="fas fa-trash"></i></button>
            </div>
        `;
        container.appendChild(page);
    });
    initSortable();
}

/**
 * INTERACTION LOGIC
 */

function initSortable() {
    const container = document.getElementById('preview-container');
    if (sortableInstance) sortableInstance.destroy();
    sortableInstance = new Sortable(container, {
        animation: 250,
        handle: '.drag-handle',
        onEnd: (evt) => {
            const movedItem = items.splice(evt.oldIndex, 1)[0];
            items.splice(evt.newIndex, 0, movedItem);
        }
    });
}

function removeItem(idx) { items.splice(idx, 1); renderPreview(); }

function moveItem(idx, step) {
    const newIdx = idx + step;
    if (newIdx >= 0 && newIdx < items.length) {
        [items[idx], items[newIdx]] = [items[newIdx], items[idx]];
        renderPreview();
    }
}

/**
 * EXPORT LOGIC
 */

async function exportPDF() {
    if (!items.length) return;
    
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'pt', 'a4');
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();

    for (let i = 0; i < items.length; i++) {
        if (i > 0) doc.addPage();
        
        const titleText = (items[i].title || "").trim();
        const hasTitle = titleText.length > 0;
        
        // 1. Add Centered Title if it exists
        if (hasTitle) {
            doc.setFontSize(10);
            doc.setTextColor(100);
            const textWidth = doc.getTextWidth(titleText);
            doc.text(titleText, (pw - textWidth) / 2, 35);
        }

        if (items[i].type === 'image') {
            const img = new Image();
            img.src = items[i].content;
            await new Promise((r) => img.onload = r);

            // Create canvas to flatten background and maintain PNG sharpness
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = img.width;
            tempCanvas.height = img.height;
            const ctx = tempCanvas.getContext('2d');
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
            ctx.drawImage(img, 0, 0);
            
            const finalData = tempCanvas.toDataURL('image/png');
            const ratio = img.width / img.height;

            let fW, fH, xOffset, yOffset;
            const margin = 40;

            if (hasTitle) {
                // If title exists, shrink image slightly and move it down
                fW = pw - margin;
                fH = fW / ratio;
                const maxH = ph - 100; 
                if (fH > maxH) { fH = maxH; fW = maxH * ratio; }
                xOffset = (pw - fW) / 2;
                yOffset = 65 + (maxH - fH) / 2;
            } else {
                // If no title, fill page and center perfectly
                fW = pw - margin;
                fH = fW / ratio;
                const maxH = ph - margin;
                if (fH > maxH) { fH = maxH; fW = maxH * ratio; }
                xOffset = (pw - fW) / 2;
                yOffset = (ph - fH) / 2;
            }
            
            doc.addImage(finalData, 'PNG', xOffset, yOffset, fW, fH, undefined, 'NONE');
        } else {
            // Standard Text Item
            doc.setFontSize(12);
            doc.setTextColor(0);
            doc.text(items[i].content, 40, hasTitle ? 80 : 40, { maxWidth: pw - 80 });
        }
    }
    doc.save("Project_Export.pdf");
}

function exportJSON() {
    const blob = new Blob([JSON.stringify(items)], { type: "application/json" });
    const a = document.createElement('a'); 
    a.href = URL.createObjectURL(blob); 
    a.download = "project_save.json"; 
    a.click();
}

function importJSON(e) {
    const reader = new FileReader();
    reader.onload = (ev) => { 
        try {
            items = JSON.parse(ev.target.result); 
            renderPreview(); 
        } catch (err) {
            alert("Invalid JSON file.");
        }
    };
    if (e.target.files[0]) reader.readAsText(e.target.files[0]);
}
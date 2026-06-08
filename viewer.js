// PDF查看器主逻辑

// 设置PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

let pdfDoc = null;
let currentPage = 1;
let totalPages = 0;
let currentZoom = 100;
let currentRotation = 0;
let annotations = [];
let selectedAnnotationTool = 'highlight';
let selectedColor = '#FFD700';

// 从URL获取PDF文件
const params = new URLSearchParams(window.location.search);
const pdfFile = params.get('file');

if (!pdfFile) {
    document.getElementById('loading').innerHTML = '<div class="error">❌ 错误：未指定PDF文件</div>';
} else {
    loadPDF(pdfFile);
}

// 加载PDF
async function loadPDF(url) {
    try {
        pdfDoc = await pdfjsLib.getDocument(url).promise;
        totalPages = pdfDoc.numPages;
        
        // 更新页面计数器
        document.getElementById('pageCounter').textContent = `/ ${totalPages}`;
        
        // 渲染第一页
        await renderPage(1);
        
        // 移除加载指示器
        document.getElementById('loading').remove();
        
        // 加载缩略图
        loadThumbnails();
        
        // 保存到最近打开文件
        saveToRecentFiles(url);
        
    } catch (error) {
        console.error('PDF加载失败:', error);
        document.getElementById('loading').innerHTML = `<div class="error">❌ 错误：无法加载PDF<br/>${error.message}</div>`;
    }
}

// 渲染页面
async function renderPage(pageNum) {
    if (pageNum < 1 || pageNum > totalPages) return;
    
    currentPage = pageNum;
    document.getElementById('pageInput').value = pageNum;
    
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: currentZoom / 100 });
    
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.className = 'pdf-canvas';
    
    const context = canvas.getContext('2d');
    const renderContext = {
        canvasContext: context,
        viewport: viewport
    };
    
    await page.render(renderContext).promise;
    
    // 应用旋转
    if (currentRotation > 0) {
        const rotated = rotateCanvas(canvas, currentRotation);
        updatePdfContainer(rotated);
    } else {
        updatePdfContainer(canvas);
    }
    
    // 更新控制按钮状态
    document.getElementById('prevPage').disabled = currentPage === 1;
    document.getElementById('nextPage').disabled = currentPage === totalPages;
}

// 旋转Canvas
function rotateCanvas(canvas, degrees) {
    const newCanvas = document.createElement('canvas');
    const rad = (degrees * Math.PI) / 180;
    
    if (Math.abs(Math.sin(rad)) > 0.9) {
        newCanvas.width = canvas.height;
        newCanvas.height = canvas.width;
    } else {
        newCanvas.width = canvas.width;
        newCanvas.height = canvas.height;
    }
    
    const ctx = newCanvas.getContext('2d');
    ctx.translate(newCanvas.width / 2, newCanvas.height / 2);
    ctx.rotate(rad);
    ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    
    return newCanvas;
}

// 更新PDF容器
function updatePdfContainer(canvas) {
    const container = document.getElementById('pdfContainer');
    container.innerHTML = '';
    container.appendChild(canvas);
}

// 加载缩略图
async function loadThumbnails() {
    const container = document.getElementById('sidebarContent');
    container.innerHTML = '';
    
    const maxThumbnails = Math.min(totalPages, 50); // 限制加载数量以提高性能
    
    for (let i = 1; i <= maxThumbnails; i++) {
        const page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale: 0.25 });
        
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.className = 'thumbnail';
        if (i === 1) canvas.classList.add('active');
        
        const context = canvas.getContext('2d');
        await page.render({ canvasContext: context, viewport: viewport }).promise;
        
        canvas.addEventListener('click', () => {
            document.querySelectorAll('.thumbnail').forEach(t => t.classList.remove('active'));
            canvas.classList.add('active');
            renderPage(i);
        });
        
        container.appendChild(canvas);
    }
}

// 保存到最近打开文件
function saveToRecentFiles(url) {
    const fileName = url.split('/').pop().split('?')[0] || 'PDF文档';
    
    chrome.storage.local.get(['recentFiles'], (result) => {
        const recentFiles = result.recentFiles || [];
        
        // 移除重复项
        const filtered = recentFiles.filter(f => f.url !== url);
        
        // 添加到开头
        filtered.unshift({
            url: url,
            name: fileName,
            time: new Date().toISOString()
        });
        
        // 只保留最近10个
        filtered.splice(10);
        
        chrome.storage.local.set({ recentFiles: filtered });
    });
}

// 页面导航
document.getElementById('prevPage').addEventListener('click', () => {
    if (currentPage > 1) {
        renderPage(currentPage - 1);
    }
});

document.getElementById('nextPage').addEventListener('click', () => {
    if (currentPage < totalPages) {
        renderPage(currentPage + 1);
    }
});

// 页码输入
document.getElementById('pageInput').addEventListener('change', (e) => {
    const pageNum = parseInt(e.target.value) || 1;
    renderPage(pageNum);
});

// 缩放控制
function updateZoom(scale) {
    currentZoom = scale;
    document.getElementById('zoomPercentage').textContent = scale + '%';
    renderPage(currentPage);
}

document.getElementById('zoomLevel').addEventListener('change', (e) => {
    if (e.target.value !== 'auto') {
        updateZoom(parseInt(e.target.value));
    }
});

document.getElementById('zoomIn').addEventListener('click', () => {
    const newZoom = Math.min(currentZoom + 25, 300);
    updateZoom(newZoom);
    document.getElementById('zoomLevel').value = 'custom';
});

document.getElementById('zoomOut').addEventListener('click', () => {
    const newZoom = Math.max(currentZoom - 25, 50);
    updateZoom(newZoom);
    document.getElementById('zoomLevel').value = 'custom';
});

// 旋转
document.getElementById('rotateBtn').addEventListener('click', () => {
    currentRotation = (currentRotation + 90) % 360;
    renderPage(currentPage);
});

// 打印
document.getElementById('printBtn').addEventListener('click', () => {
    window.print();
});

// 下载
document.getElementById('downloadBtn').addEventListener('click', () => {
    if (pdfFile && pdfFile.startsWith('http')) {
        const fileName = pdfFile.split('/').pop().split('?')[0] || 'document.pdf';
        chrome.downloads.download({
            url: pdfFile,
            filename: fileName
        });
    } else {
        alert('无法下载本地文件');
    }
});

// 侧边栏切换
document.getElementById('sidebarToggle').addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    sidebar.style.display = sidebar.style.display === 'none' ? 'flex' : 'none';
});

// 注释切换
document.getElementById('annotationToggle').addEventListener('click', () => {
    const panel = document.getElementById('annotationPanel');
    panel.classList.toggle('active');
});

// 注释工具选择
document.querySelectorAll('.annotation-tool').forEach(tool => {
    tool.addEventListener('click', () => {
        document.querySelectorAll('.annotation-tool').forEach(t => t.classList.remove('active'));
        tool.classList.add('active');
        selectedAnnotationTool = tool.dataset.tool;
    });
});

// 颜色选择
document.querySelectorAll('.color-option').forEach(color => {
    color.addEventListener('click', () => {
        document.querySelectorAll('.color-option').forEach(c => c.classList.remove('active'));
        color.classList.add('active');
        selectedColor = color.dataset.color;
    });
});

// 清除批注
document.getElementById('clearAnnotations').addEventListener('click', () => {
    if (confirm('确定要清除所有批注吗？')) {
        annotations = [];
        renderPage(currentPage);
    }
});

// 键盘快捷键
document.addEventListener('keydown', (e) => {
    if (e.key === ' ') {
        e.preventDefault();
        if (currentPage < totalPages) {
            renderPage(currentPage + 1);
        }
    } else if (e.key === 'ArrowLeft') {
        if (currentPage > 1) {
            renderPage(currentPage - 1);
        }
    } else if (e.key === 'ArrowRight') {
        if (currentPage < totalPages) {
            renderPage(currentPage + 1);
        }
    } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        const newZoom = Math.min(currentZoom + 25, 300);
        updateZoom(newZoom);
    } else if (e.key === '-') {
        e.preventDefault();
        const newZoom = Math.max(currentZoom - 25, 50);
        updateZoom(newZoom);
    } else if (e.key === '0') {
        updateZoom(100);
    }
});

// 侧边栏标签切换
document.querySelectorAll('.sidebar-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.sidebar-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
    });
});

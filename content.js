// 监听来自popup的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'findPdfLinks') {
        const links = [];
        
        // 查找所有PDF链接
        document.querySelectorAll('a[href*=".pdf"]').forEach(link => {
            links.push({
                href: link.href,
                text: link.textContent || link.getAttribute('title') || '未命名PDF'
            });
        });
        
        // 查找embed和object标签中的PDF
        document.querySelectorAll('embed[src*=".pdf"], object[data*=".pdf"]').forEach(elem => {
            const src = elem.src || elem.data;
            if (src) {
                links.push({
                    href: src,
                    text: '嵌入的PDF'
                });
            }
        });
        
        sendResponse({ links: links });
    }
});

// 在页面中创建上下文菜单
document.addEventListener('contextmenu', (e) => {
    const target = e.target;
    
    // 如果右键点击PDF链接
    if (target.tagName === 'A' && target.href.includes('.pdf')) {
        chrome.runtime.sendMessage({
            action: 'savePdfLink',
            link: target.href
        });
    }
}, true);

// 检测页面上的PDF查看器
function detectPdfViewers() {
    // 检测Google Docs Viewer
    if (window.location.hostname.includes('docs.google.com')) {
        injectPdfViewerControls();
    }
    
    // 检测其他PDF查看器
    const isPdfViewer = document.contentType === 'application/pdf' ||
                       document.querySelector('object[type="application/pdf"]') ||
                       document.querySelector('embed[type="application/pdf"]');
    
    if (isPdfViewer) {
        injectPdfViewerControls();
    }
}

function injectPdfViewerControls() {
    // 创建控制栏
    const toolbar = document.createElement('div');
    toolbar.id = 'pdf-pro-toolbar';
    toolbar.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        padding: 10px 20px;
        color: white;
        z-index: 10000;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        display: flex;
        gap: 10px;
        align-items: center;
    `;
    
    toolbar.innerHTML = `
        <span style="font-weight: bold;">📄 PDF Pro</span>
        <button id="pdfToolbarHighlight" style="padding: 6px 12px; background: rgba(255,255,255,0.2); color: white; border: 1px solid white; border-radius: 4px; cursor: pointer; font-size: 12px;">
            高亮
        </button>
        <button id="pdfToolbarNote" style="padding: 6px 12px; background: rgba(255,255,255,0.2); color: white; border: 1px solid white; border-radius: 4px; cursor: pointer; font-size: 12px;">
            批注
        </button>
        <button id="pdfToolbarBookmark" style="padding: 6px 12px; background: rgba(255,255,255,0.2); color: white; border: 1px solid white; border-radius: 4px; cursor: pointer; font-size: 12px;">
            书签
        </button>
    `;
    
    document.body.insertBefore(toolbar, document.body.firstChild);
    
    // 调整页面顶部间距
    if (document.body.style.marginTop === '') {
        document.body.style.marginTop = '50px';
    }
}

// 页面加载完成时检测
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', detectPdfViewers);
} else {
    detectPdfViewers();
}

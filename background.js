// 服务工作进程 - 处理后台任务

// 监听extension安装事件
chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
        // 打开欢迎页面
        chrome.tabs.create({ url: 'welcome.html' });
    }
});

// 监听来自content.js的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'savePdfLink') {
        // 保存PDF链接到历史记录
        chrome.storage.local.get(['pdfHistory'], (result) => {
            const history = result.pdfHistory || [];
            history.unshift({
                url: request.link,
                title: request.title || 'PDF文档',
                time: new Date().toISOString()
            });
            // 只保留最近100个
            history.splice(100);
            chrome.storage.local.set({ pdfHistory: history });
        });
    }
});

// 创建右键菜单
chrome.contextMenus.create({
    id: 'open-with-pdf-pro',
    title: '用PDF Pro打开',
    contexts: ['link'],
    targetUrlPatterns: ['*://*.pdf', '*://*/*.pdf']
});

chrome.contextMenus.create({
    id: 'download-pdf',
    title: '下载此PDF',
    contexts: ['link'],
    targetUrlPatterns: ['*://*.pdf', '*://*/*.pdf']
});

// 处理右键菜单点击
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'open-with-pdf-pro') {
        const viewerUrl = chrome.runtime.getURL('viewer.html') + '?file=' + encodeURIComponent(info.linkUrl);
        chrome.tabs.create({ url: viewerUrl });
    } else if (info.menuItemId === 'download-pdf') {
        chrome.downloads.download({
            url: info.linkUrl,
            filename: 'document.pdf'
        });
    }
});

// 初始化存储
chrome.storage.sync.get(null, (items) => {
    if (Object.keys(items).length === 0) {
        chrome.storage.sync.set({
            defaultZoom: 'auto',
            pageMode: 'single',
            darkMode: false,
            enabledFeatures: {
                annotation: true,
                highlight: true,
                bookmark: true,
                signature: true,
                conversion: true,
                merge: true,
                split: true
            }
        });
    }
});

// 标签页导航
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tabName = btn.dataset.tab;
        
        // 移除所有active类
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
        
        // 添加active类
        btn.classList.add('active');
        document.getElementById(`${tabName}-tab`).classList.add('active');
        
        // 保存用户选择
        chrome.storage.local.set({ lastTab: tabName });
    });
});

// 恢复上次选择的标签
chrome.storage.local.get(['lastTab'], (result) => {
    if (result.lastTab) {
        const btn = document.querySelector(`[data-tab="${result.lastTab}"]`);
        if (btn) btn.click();
    }
});

// 打开本地PDF
document.getElementById('openPdfBtn').addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf';
    input.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            // 使用 FileReader 读取文件为 ArrayBuffer
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    // 将 ArrayBuffer 转换为 Uint8Array
                    const arrayBuffer = event.target.result;
                    const uint8Array = new Uint8Array(arrayBuffer);
                    
                    // 转换为 Base64 字符串
                    let binaryString = '';
                    for (let i = 0; i < uint8Array.byteLength; i++) {
                        binaryString += String.fromCharCode(uint8Array[i]);
                    }
                    const base64Data = btoa(binaryString);
                    
                    // 保存文件数据和元信息到 Chrome 存储
                    chrome.storage.local.set({
                        currentPdfData: base64Data,
                        currentPdfName: file.name,
                        currentPdfSize: file.size,
                        currentPdfTime: new Date().toISOString()
                    }, () => {
                        // 打开查看器，使用 local 模式
                        const viewerUrl = chrome.runtime.getURL('viewer.html') + '?mode=local';
                        chrome.tabs.create({ url: viewerUrl });
                        
                        // 添加到最近打开文件列表
                        chrome.storage.local.get(['recentFiles'], (result) => {
                            const recentFiles = result.recentFiles || [];
                            
                            // 移除重复项
                            const filtered = recentFiles.filter(f => !f.url.startsWith('local:') || f.name !== file.name);
                            
                            // 添加到开头
                            filtered.unshift({
                                name: file.name,
                                url: 'local:' + file.name,
                                time: new Date().getTime(),
                                isLocal: true
                            });
                            
                            // 只保留最近10个
                            filtered.splice(10);
                            chrome.storage.local.set({ recentFiles: filtered });
                        });
                    });
                } catch (error) {
                    console.error('文件读取失败:', error);
                    alert('文件读取失败，请检查文件格式');
                }
            };
            
            reader.onerror = (error) => {
                console.error('FileReader 错误:', error);
                alert('无法读取文件');
            };
            
            reader.readAsArrayBuffer(file);
        }
    });
    input.click();
});

// 下载PDF
document.getElementById('downloadPdfBtn').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    chrome.tabs.sendMessage(tab.id, { action: 'findPdfLinks' }, (response) => {
        if (response && response.links.length > 0) {
            openDownloadModal(response.links);
        } else {
            alert('未找到PDF链接');
        }
    });
});

// 下载模态框
function openDownloadModal(links) {
    const modal = document.getElementById('toolModal');
    const body = document.getElementById('toolModalBody');
    
    let html = '<h2>选择要下载的PDF</h2>';
    html += '<div class="download-list" style="max-height: 300px; overflow-y: auto;">';
    
    links.forEach((link, index) => {
        html += `
            <div class="download-item" style="padding: 10px; border-bottom: 1px solid #eee;">
                <input type="checkbox" id="pdf-${index}" checked />
                <label for="pdf-${index}" style="margin-left: 8px;">
                    ${link.text || '未命名PDF'}
                </label>
                <div style="font-size: 11px; color: #999; margin-top: 5px; word-break: break-all;">
                    ${link.href}
                </div>
            </div>
        `;
    });
    
    html += '</div>';
    html += `
        <div style="margin-top: 15px; display: flex; gap: 10px;">
            <button id="downloadAll" style="flex: 1; padding: 10px; background: #667eea; color: white; border: none; border-radius: 4px; cursor: pointer;">
                下载选中项
            </button>
            <button class="modal-close" style="position: static; flex: 0; padding: 10px 15px; background: #f0f0f0; color: #333; border: none; border-radius: 4px; cursor: pointer;">
                取消
            </button>
        </div>
    `;
    
    body.innerHTML = html;
    modal.classList.remove('hidden');
    
    document.getElementById('downloadAll').addEventListener('click', () => {
        const selected = [];
        links.forEach((link, index) => {
            if (document.getElementById(`pdf-${index}`).checked) {
                selected.push(link);
            }
        });
        
        selected.forEach(link => {
            chrome.downloads.download({
                url: link.href,
                filename: link.text || 'document.pdf'
            });
        });
        
        modal.classList.add('hidden');
        alert(`已开始下载 ${selected.length} 个文件`);
    });
}

// 工具点击事件
document.querySelectorAll('.tool-item').forEach(item => {
    item.addEventListener('click', () => {
        const tool = item.dataset.tool;
        openToolModal(tool);
    });
});

function openToolModal(tool) {
    const modal = document.getElementById('toolModal');
    const body = document.getElementById('toolModalBody');
    
    const tools = {
        merge: {
            title: '合并PDF',
            content: `
                <h2>合并多个PDF���件</h2>
                <p style="color: #666; margin: 10px 0;">选择要合并的PDF文件（顺序很重要）</p>
                <div id="mergeFiles" style="border: 2px dashed #ccc; padding: 20px; text-align: center; border-radius: 4px; margin: 15px 0; cursor: pointer; transition: all 0.3s;">
                    <p>拖拽文件到这里或点击选择</p>
                </div>
                <div id="mergeFilesList" style="margin: 15px 0;"></div>
                <button id="doMerge" style="width: 100%; padding: 10px; background: #667eea; color: white; border: none; border-radius: 4px; cursor: pointer; margin-top: 10px;">
                    开始合并
                </button>
            `
        },
        split: {
            title: '拆分PDF',
            content: `
                <h2>拆分PDF文件</h2>
                <p style="color: #666; margin: 10px 0;">选择一个PDF文件进行拆分</p>
                <input type="file" id="splitPdfFile" accept=".pdf" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; margin: 15px 0;" />
                <div style="margin: 15px 0;">
                    <label style="display: block; margin-bottom: 8px;">拆分方式：</label>
                    <select id="splitMode" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
                        <option value="range">按页码范围</option>
                        <option value="split">按指定间隔拆分</option>
                    </select>
                </div>
                <button id="doSplit" style="width: 100%; padding: 10px; background: #667eea; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    开始拆分
                </button>
            `
        },
        convert: {
            title: '格式转换',
            content: `
                <h2>PDF格式转换</h2>
                <p style="color: #666; margin: 10px 0;">将PDF转换为其他格式</p>
                <input type="file" id="convertPdfFile" accept=".pdf" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; margin: 15px 0;" />
                <label style="display: block; margin-bottom: 8px;">转换格式：</label>
                <select id="convertFormat" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; margin-bottom: 15px;">
                    <option value="docx">Word (.docx)</option>
                    <option value="xlsx">Excel (.xlsx)</option>
                    <option value="pptx">PowerPoint (.pptx)</option>
                    <option value="jpg">JPEG (.jpg)</option>
                    <option value="png">PNG (.png)</option>
                </select>
                <button id="doConvert" style="width: 100%; padding: 10px; background: #667eea; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    开始转换
                </button>
            `
        },
        compress: {
            title: '压缩PDF',
            content: `
                <h2>压缩PDF文件</h2>
                <p style="color: #666; margin: 10px 0;">减小PDF文件大小，保持良好质量</p>
                <input type="file" id="compressPdfFile" accept=".pdf" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; margin: 15px 0;" />
                <label style="display: block; margin-bottom: 8px;">压缩级别：</label>
                <select id="compressLevel" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; margin-bottom: 15px;">
                    <option value="low">低压缩 - 最高质量</option>
                    <option value="medium" selected>中等压缩</option>
                    <option value="high">高压缩 - 较小文件</option>
                </select>
                <button id="doCompress" style="width: 100%; padding: 10px; background: #667eea; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    开始压缩
                </button>
            `
        },
        extract: {
            title: '提取内容',
            content: `
                <h2>从PDF提取内容</h2>
                <p style="color: #666; margin: 10px 0;">提取文本、图片或表格</p>
                <input type="file" id="extractPdfFile" accept=".pdf" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; margin: 15px 0;" />
                <label style="display: block; margin-bottom: 8px;">提取类型：</label>
                <select id="extractType" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; margin-bottom: 15px;">
                    <option value="text">文本</option>
                    <option value="images">图片</option>
                    <option value="tables">表格</option>
                    <option value="all">全部</option>
                </select>
                <button id="doExtract" style="width: 100%; padding: 10px; background: #667eea; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    开始提取
                </button>
            `
        },
        protect: {
            title: 'PDF保护',
            content: `
                <h2>PDF安全保护</h2>
                <p style="color: #666; margin: 10px 0;">添加密码或去除加密</p>
                <input type="file" id="protectPdfFile" accept=".pdf" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; margin: 15px 0;" />
                <label style="display: block; margin-bottom: 8px;">操作类型：</label>
                <select id="protectType" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; margin-bottom: 15px;">
                    <option value="add">添加密码</option>
                    <option value="remove">移除密码</option>
                    <option value="change">修改密码</option>
                </select>
                <input type="password" id="protectPassword" placeholder="输入密码" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; margin-bottom: 15px;" />
                <button id="doProtect" style="width: 100%; padding: 10px; background: #667eea; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    应用保护
                </button>
            `
        }
    };
    
    if (tools[tool]) {
        body.innerHTML = tools[tool].content;
        modal.classList.remove('hidden');
    }
}

// 关闭模态框
document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => {
        document.getElementById('toolModal').classList.add('hidden');
    });
});

// 点击模态框外部关闭
document.getElementById('toolModal').addEventListener('click', (e) => {
    if (e.target.id === 'toolModal') {
        document.getElementById('toolModal').classList.add('hidden');
    }
});

// 设置 - 加载设置
chrome.storage.sync.get({
    defaultZoom: 'auto',
    pageMode: 'single',
    darkMode: false
}, (items) => {
    document.getElementById('defaultZoom').value = items.defaultZoom;
    document.getElementById('pageMode').value = items.pageMode;
    document.getElementById('darkMode').checked = items.darkMode;
    
    if (items.darkMode) {
        document.body.classList.add('dark-mode');
    }
});

// 设置 - 保存设置
document.getElementById('defaultZoom').addEventListener('change', (e) => {
    chrome.storage.sync.set({ defaultZoom: e.target.value });
});

document.getElementById('pageMode').addEventListener('change', (e) => {
    chrome.storage.sync.set({ pageMode: e.target.value });
});

document.getElementById('darkMode').addEventListener('change', (e) => {
    chrome.storage.sync.set({ darkMode: e.target.checked });
    if (e.target.checked) {
        document.body.classList.add('dark-mode');
    } else {
        document.body.classList.remove('dark-mode');
    }
});

// 加载最近打开的文件
function loadRecentFiles() {
    chrome.storage.local.get(['recentFiles'], (result) => {
        const recentFiles = result.recentFiles || [];
        const container = document.getElementById('recentFiles');
        
        if (recentFiles.length === 0) {
            container.innerHTML = '<div class="recent-empty">还没有打开过PDF文件</div>';
            return;
        }
        
        let html = '';
        recentFiles.forEach(file => {
            const time = new Date(file.time);
            const timeStr = time.toLocaleDateString() + ' ' + time.toLocaleTimeString();
            html += `
                <div class="recent-item" onclick="openRecentFile('${file.url}', ${file.isLocal || false})">
                    <span class="recent-item-name">📄 ${file.name}</span>
                    <span class="recent-item-time">${timeStr}</span>
                </div>
            `;
        });
        
        container.innerHTML = html;
    });
}

loadRecentFiles();

window.openRecentFile = function(url, isLocal) {
    if (isLocal) {
        // 本地文件，使用 local 模式
        const viewerUrl = chrome.runtime.getURL('viewer.html') + '?mode=local&file=' + encodeURIComponent(url.replace('local:', ''));
        chrome.tabs.create({ url: viewerUrl });
    } else {
        // 网络文件
        const viewerUrl = chrome.runtime.getURL('viewer.html') + '?file=' + encodeURIComponent(url);
        chrome.tabs.create({ url: viewerUrl });
    }
};
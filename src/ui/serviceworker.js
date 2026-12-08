/**
 * Service Worker 生成模組
 * 提供離線支援和快取管理
 */

/**
 * 生成 Service Worker 指令碼
 * @returns {Response} Service Worker JavaScript 回應
 */
export function createServiceWorker(env = {}) {
	const embeddedBuildVersion = typeof globalThis.__BUILD_SW_VERSION__ === 'string' ? globalThis.__BUILD_SW_VERSION__ : '';
	// 🚀 自動版本管理：從環境變數讀取版本號
	// 支援多種版本策略：
	// 1. env.SW_VERSION - 建置時注入的版本號（推薦）
	// 2. env.BUILD_TIMESTAMP - 建置時間戳
	// 3. __BUILD_SW_VERSION__ - 單檔案 release 建置時內嵌的版本號
	// 4. 'v1' - 預設版本（後備）
	const version = env.SW_VERSION || env.BUILD_TIMESTAMP || embeddedBuildVersion || 'v1';

	// 生成快取名稱
	const CACHE_NAME = `2fa-cache-${version}`;
	const RUNTIME_CACHE = `2fa-runtime-${version}`;

	const swScript = `
/**
 * 2FA - Service Worker
 * 版本: ${version}
 * 生成時間: ${new Date().toISOString()}
 *
 * ⚡ 自動版本管理：
 * - 每次部署自動更新快取版本
 * - 自動清理舊版本快取
 * - 無需手動維護版本號
 * 提供離線支援和資源快取
 */

const CACHE_NAME = '${CACHE_NAME}';
const RUNTIME_CACHE = '${RUNTIME_CACHE}';
const DB_NAME = '2fa-offline-db';
const DB_VERSION = 1;
const SW_VERSION = '${version}';
const STORE_NAME = 'pending-operations';

// 版本資訊（用於除錯）
console.log('[SW] Service Worker 版本:', SW_VERSION);
console.log('[SW] 快取名稱:', CACHE_NAME);

// 需要快取的靜態資源
const STATIC_RESOURCES = [
  '/',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png'
  // 注意：API 請求不快取，因為需要即時資料
];

// 外部 CDN 資源（Service Worker 會自動快取）
const CDN_RESOURCES = [
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'
];

// ==================== IndexedDB 操作 ====================

/**
 * 開啟 IndexedDB 資料庫
 * @returns {Promise<IDBDatabase>}
 */
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error('[SW] IndexedDB 開啟失敗:', request.error);
      reject(request.error);
    };

    request.onsuccess = () => {
      console.log('[SW] IndexedDB 開啟成功');
      resolve(request.result);
    };

    request.onupgradeneeded = (event) => {
      console.log('[SW] IndexedDB 升級中...');
      const db = event.target.result;

      // 建立物件儲存（如果不存在）
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const objectStore = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        objectStore.createIndex('timestamp', 'timestamp', { unique: false });
        objectStore.createIndex('type', 'type', { unique: false });
        console.log('[SW] IndexedDB 物件儲存已建立');
      }
    };
  });
}

/**
 * 儲存待同步操作到 IndexedDB
 * @param {Object} operation - 操作物件
 * @returns {Promise<string>} 操作ID
 */
async function saveOperation(operation) {
  try {
    const db = await openDatabase();
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    // 生成唯一ID
    operation.id = operation.id || \`op-\${Date.now()}-\${Math.random().toString(36).substr(2, 9)}\`;
    operation.timestamp = operation.timestamp || Date.now();
    operation.retryCount = operation.retryCount || 0;
    operation.status = 'pending';

    await new Promise((resolve, reject) => {
      const request = store.put(operation);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    console.log('[SW] 操作已儲存到 IndexedDB:', operation.id, operation.type);
    return operation.id;
  } catch (error) {
    console.error('[SW] 儲存操作到 IndexedDB 失敗:', error);
    throw error;
  }
}

/**
 * 取得所有待同步操作
 * @returns {Promise<Array>}
 */
async function getPendingOperations() {
  try {
    const db = await openDatabase();
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index('timestamp');

    return new Promise((resolve, reject) => {
      const request = index.getAll();
      request.onsuccess = () => {
        const operations = request.result.filter(op => op.status === 'pending');
        console.log(\`[SW] 取得到 \${operations.length} 個待同步操作\`);
        resolve(operations);
      };
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('[SW] 取得待同步操作失敗:', error);
    return [];
  }
}

/**
 * 刪除已同步操作
 * @param {string} operationId - 操作ID
 * @returns {Promise<void>}
 */
async function deleteOperation(operationId) {
  try {
    const db = await openDatabase();
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    await new Promise((resolve, reject) => {
      const request = store.delete(operationId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });

    console.log('[SW] 操作已從 IndexedDB 刪除:', operationId);
  } catch (error) {
    console.error('[SW] 刪除操作失敗:', error);
    throw error;
  }
}

/**
 * 更新操作狀態
 * @param {string} operationId - 操作ID
 * @param {Object} updates - 更新資料
 * @returns {Promise<void>}
 */
async function updateOperation(operationId, updates) {
  try {
    const db = await openDatabase();
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    const operation = await new Promise((resolve, reject) => {
      const request = store.get(operationId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    if (operation) {
      Object.assign(operation, updates);
      await new Promise((resolve, reject) => {
        const request = store.put(operation);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
      console.log('[SW] 操作已更新:', operationId);
    }
  } catch (error) {
    console.error('[SW] 更新操作失敗:', error);
    throw error;
  }
}

/**
 * 取得待同步運算元量
 * @returns {Promise<number>}
 */
async function getPendingOperationsCount() {
  try {
    const operations = await getPendingOperations();
    return operations.length;
  } catch (error) {
    console.error('[SW] 取得待同步運算元量失敗:', error);
    return 0;
  }
}

/**
 * Service Worker 安裝事件
 * 預快取靜態資源
 */
self.addEventListener('install', event => {
  console.log('[SW] 正在安裝 Service Worker...');
  
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      console.log('[SW] 預快取靜態資源...');
      // 只快取靜態資源，CDN 資源在首次請求時按需快取
      return cache.addAll(STATIC_RESOURCES).catch(err => {
        console.warn('[SW] 預快取靜態資源部分失敗:', err);
        // 即使失敗也繼續，不影響 Service Worker 安裝
        return Promise.resolve();
      });
    }).then(() => {
      console.log('[SW] Service Worker 安裝完成');
      console.log('[SW] CDN 資源將在首次請求時自動快取（使用 CORS 模式）');
      // 立即啟用，不等待
      return self.skipWaiting();
    }).catch(err => {
      console.error('[SW] Service Worker 安裝失敗:', err);
    })
  );
});

/**
 * Service Worker 啟用事件
 * 清理舊快取
 */
self.addEventListener('activate', event => {
  console.log('[SW] 正在啟用 Service Worker...');
  
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames
          .filter(cacheName => {
            // 刪除舊版本快取
            return cacheName !== CACHE_NAME && cacheName !== RUNTIME_CACHE;
          })
          .map(cacheName => {
            console.log('[SW] 刪除舊快取:', cacheName);
            return caches.delete(cacheName);
          })
      );
    }).then(() => {
      console.log('[SW] Service Worker 啟用完成');
      // 立即控制所有頁面
      return self.clients.claim();
    })
  );
});

/**
 * Service Worker Fetch 事件
 * 實現快取策略和離線佇列
 */
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Favicon 代理請求：快取優先策略（在 API 請求之前處理）
  if (url.pathname.startsWith('/api/favicon/')) {
    event.respondWith(
      caches.match(request).then(cachedResponse => {
        if (cachedResponse) {
          console.log('[SW] Favicon 從快取返回:', url.pathname);
          return cachedResponse;
        }

        // 快取未命中，從網路取得
        console.log('[SW] Favicon 從網路取得:', url.pathname);
        return fetch(request).then(response => {
          // 只快取成功的回應
          if (response && response.ok) {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(request, responseToCache);
              console.log('[SW] Favicon 已快取:', url.pathname);
            });
          }
          return response;
        }).catch(err => {
          console.error('[SW] Favicon 載入失敗:', url.pathname, err);
          // 返回空回應，觸發 img onerror
          return new Response('', {
            status: 404,
            statusText: 'Not Found',
            headers: { 'Content-Type': 'text/plain' }
          });
        });
      })
    );
    return;
  }

  // API 請求：網路優先，失敗時儲存到離線佇列
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(async err => {
        console.error('[SW] API 請求失敗:', url.pathname, err);

        // 只有修改資料的請求才儲存到離線佇列（POST、PUT、DELETE）
        const method = request.method.toUpperCase();
        if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
          try {
            // 讀取請求體
            const requestClone = request.clone();
            let requestBody = null;

            try {
              requestBody = await requestClone.json();
            } catch (jsonError) {
              console.warn('[SW] 無法解析請求體為 JSON:', jsonError);
              requestBody = await requestClone.text();
            }

            // 確定操作類型
            let operationType = 'UNKNOWN';
            if (method === 'POST' && url.pathname === '/api/secrets') {
              operationType = 'ADD';
            } else if (method === 'POST' && url.pathname === '/api/secrets/batch') {
              operationType = 'BATCH_ADD';
            } else if (method === 'PUT' && url.pathname.startsWith('/api/secrets/')) {
              operationType = 'UPDATE';
            } else if (method === 'DELETE' && url.pathname.startsWith('/api/secrets/')) {
              operationType = 'DELETE';
            }

            if (operationType === 'UNKNOWN') {
              return new Response(
                JSON.stringify({
                  error: '離線不可用',
                  detail: '當前請求需要線上完成，無法加入離線同步佇列',
                  offline: true,
                  queued: false
                }),
                {
                  status: 503,
                  statusText: 'Service Unavailable',
                  headers: { 'Content-Type': 'application/json' }
                }
              );
            }

            // 儲存到 IndexedDB
            const operation = {
              type: operationType,
              url: url.pathname,
              method: method,
              data: requestBody,
              headers: {
                'Content-Type': request.headers.get('Content-Type') || 'application/json'
              }
            };

            const operationId = await saveOperation(operation);
            console.log('[SW] 離線操作已儲存，等待同步:', operationId, operationType);

            // 註冊 Background Sync
            try {
              await self.registration.sync.register('sync-operations');
              console.log('[SW] Background Sync 已註冊');
            } catch (syncError) {
              console.warn('[SW] Background Sync 註冊失敗:', syncError);
            }

            // 通知前端操作已排隊
            return new Response(
              JSON.stringify({
                success: true,
                queued: true,
                operationId: operationId,
                message: '您處於離線狀態，操作已儲存，網路恢復後將自動同步',
                offline: true
              }),
              {
                status: 202, // Accepted
                statusText: 'Accepted - Queued for sync',
                headers: { 'Content-Type': 'application/json' }
              }
            );
          } catch (saveError) {
            console.error('[SW] 儲存離線操作失敗:', saveError);
            // 如果儲存失敗，返回標準錯誤
            return new Response(
              JSON.stringify({
                error: '網路連線失敗',
                detail: '無法連線到伺服器，且無法儲存離線操作',
                offline: true
              }),
              {
                status: 503,
                statusText: 'Service Unavailable',
                headers: { 'Content-Type': 'application/json' }
              }
            );
          }
        }

        // GET 請求失敗時返回標準錯誤（不儲存到佇列）
        return new Response(
          JSON.stringify({
            error: '網路連線失敗',
            detail: '無法連線到伺服器，請檢查網路連線',
            offline: true
          }),
          {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'application/json' }
          }
        );
      })
    );
    return;
  }
  
  // 主頁和動態內容：網路優先，離線時使用快取（Network First）
  // 這確保使用者總是看到最新版本，只有在離線時才使用快取
  if (url.pathname === '/' || url.pathname === '') {
    event.respondWith(
      fetch(request, { redirect: 'follow' })
        .then(response => {
          // 網路請求成功，更新快取
          if (response && response.status === 200) {
            console.log('[SW] 從網路取得並更新快取:', url.pathname);
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(request, responseToCache);
            });
          }
          return response;
        })
        .catch(err => {
          // 網路請求失敗（離線），嘗試使用快取
          console.log('[SW] 網路請求失敗，使用快取:', url.pathname, err.message);
          return caches.match(request).then(cachedResponse => {
            if (cachedResponse) {
              console.log('[SW] 從快取返回（離線模式）:', url.pathname);
              return cachedResponse;
            }
            // 快取也沒有，返回離線頁面提示
            return new Response(
              '<html><body><h1>離線模式</h1><p>無法連線到伺服器，請檢查網路連線。</p></body></html>',
              {
                status: 503,
                statusText: 'Service Unavailable',
                headers: { 'Content-Type': 'text/html; charset=utf-8' }
              }
            );
          });
        })
    );
    return;
  }
  
  // 外部資源（CDN 庫、favicon、logo等）
  if (url.origin !== location.origin) {
    // 只快取我們指定的 CDN 資源（jsQR 和 qrcode-generator）
    const isCDNLibrary = CDN_RESOURCES.some(cdn => url.href.startsWith(cdn));
    
    if (isCDNLibrary) {
      // CDN 庫：快取優先策略（使用 CORS 模式）
      event.respondWith(
        caches.match(request).then(cachedResponse => {
          if (cachedResponse) {
            console.log('[SW] CDN 資源從快取返回:', url.href);
            // 後臺更新策略（stale-while-revalidate）
            fetch(request, { mode: 'cors', redirect: 'follow' }).then(response => {
              if (response && response.status === 200) {
                caches.open(CACHE_NAME).then(cache => {
                  cache.put(request, response);
                  console.log('[SW] CDN 資源已更新快取:', url.href);
                });
              }
            }).catch(() => {
              // 後臺更新失敗，不影響
            });
            return cachedResponse;
          }
          
          // 快取未命中，從網路取得（使用 CORS 模式）
          console.log('[SW] CDN 資源從網路取得:', url.href);
          return fetch(request, { mode: 'cors', redirect: 'follow' }).then(response => {
            // 只快取成功的 CORS 回應
            if (response && response.status === 200 && response.type === 'cors') {
              const responseToCache = response.clone();
              caches.open(CACHE_NAME).then(cache => {
                cache.put(request, responseToCache);
                console.log('[SW] CDN 資源已快取（CORS 模式）:', url.href);
              });
            }
            return response;
          }).catch(err => {
            console.error('[SW] CDN 資源載入失敗:', url.href, err);
            // 如果網路失敗，嘗試再次從快取取得（防止競態條件）
            return caches.match(request).then(cached => {
              if (cached) {
                console.log('[SW] 從快取降級返回:', url.href);
                return cached;
              }
              throw err;
            });
          });
        })
      );
    } else {
      // 其他外部資源（favicon、logo等）：直接透傳，不快取
      // 這樣可以避免 CORS 錯誤和不必要的快取
      event.respondWith(
        fetch(request, { redirect: 'follow' }).catch(() => {
          // 載入失敗時靜默處理，返回空回應
          // 避免控制台錯誤日誌
          return new Response('', {
            status: 404,
            statusText: 'Not Found'
          });
        })
      );
    }
    return;
  }
  
  // 其他請求：網路優先
  event.respondWith(
    fetch(request, { redirect: 'follow' }).catch(err => {
      console.error('[SW] 請求失敗:', url.pathname, err);
      // 返回離線頁面或錯誤資訊
      return new Response('離線模式：無法訪問此資源', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })
  );
});

/**
 * 處理推送通知（未來功能）
 */
self.addEventListener('push', event => {
  console.log('[SW] 收到推送通知');
  
  if (!event.data) {
    console.warn('[SW] 推送通知無資料');
    return;
  }
  
  const data = event.data.json();
  const title = data.title || '2FA';
  const options = {
    body: data.body || '您有新的通知',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    vibrate: [200, 100, 200],
    data: data.data || {},
    actions: data.actions || []
  };
  
  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

/**
 * 處理通知點選（未來功能）
 */
self.addEventListener('notificationclick', event => {
  console.log('[SW] 通知被點選');
  event.notification.close();
  
  event.waitUntil(
    clients.openWindow('/')
  );
});

/**
 * 處理後臺同步
 * 網路恢復時自動同步離線操作
 */
self.addEventListener('sync', event => {
  console.log('[SW] 後臺同步事件觸發:', event.tag);

  if (event.tag === 'sync-operations') {
    event.waitUntil(syncPendingOperations());
  }
});

/**
 * 同步所有待處理的離線操作
 * @returns {Promise<void>}
 */
async function syncPendingOperations() {
  try {
    console.log('[SW] 開始同步離線操作...');
    const operations = await getPendingOperations();

    if (operations.length === 0) {
      console.log('[SW] 沒有待同步的操作');
      return;
    }

    console.log(\`[SW] 找到 \${operations.length} 個待同步操作\`);

    // 按時間戳順序同步
    operations.sort((a, b) => a.timestamp - b.timestamp);

    let successCount = 0;
    let failCount = 0;

    for (const operation of operations) {
      try {
        console.log('[SW] 正在同步操作:', operation.id, operation.type);

        // 建置請求
        const requestOptions = {
          method: operation.method,
          headers: operation.headers || { 'Content-Type': 'application/json' },
          credentials: 'include' // 包含認證 Cookie
        };

        // 新增請求體（如果有）
        if (operation.data && (operation.method === 'POST' || operation.method === 'PUT')) {
          requestOptions.body = typeof operation.data === 'string'
            ? operation.data
            : JSON.stringify(operation.data);
        }

        // 傳送請求
        const response = await fetch(operation.url, requestOptions);

        if (response.ok) {
          // 同步成功，刪除操作
          await deleteOperation(operation.id);
          successCount++;
          console.log('[SW] 操作同步成功:', operation.id, operation.type);

          // 通知前端同步成功
          await notifyClients({
            type: 'SYNC_SUCCESS',
            operationId: operation.id,
            operationType: operation.type
          });
        } else {
          // 同步失敗，增加重試計數
          const newRetryCount = (operation.retryCount || 0) + 1;

          if (newRetryCount >= 5) {
            // 超過最大重試次數，標記為失敗
            await updateOperation(operation.id, {
              status: 'failed',
              retryCount: newRetryCount,
              lastError: \`HTTP \${response.status}: \${response.statusText}\`
            });
            failCount++;
            console.error('[SW] 操作同步失敗（超過最大重試次數）:', operation.id);

            // 通知前端同步失敗
            await notifyClients({
              type: 'SYNC_FAILED',
              operationId: operation.id,
              operationType: operation.type,
              error: \`HTTP \${response.status}\`
            });
          } else {
            // 更新重試計數
            await updateOperation(operation.id, {
              retryCount: newRetryCount,
              lastError: \`HTTP \${response.status}: \${response.statusText}\`
            });
            failCount++;
            console.warn('[SW] 操作同步失敗，將重試:', operation.id, \`(\${newRetryCount}/5)\`);
          }
        }
      } catch (error) {
        // 網路錯誤或其他異常
        console.error('[SW] 同步操作時出錯:', operation.id, error);
        const newRetryCount = (operation.retryCount || 0) + 1;

        if (newRetryCount >= 5) {
          await updateOperation(operation.id, {
            status: 'failed',
            retryCount: newRetryCount,
            lastError: error.message
          });
          failCount++;
        } else {
          await updateOperation(operation.id, {
            retryCount: newRetryCount,
            lastError: error.message
          });
          failCount++;
        }
      }
    }

    console.log(\`[SW] 同步完成: 成功 \${successCount} 個, 失敗 \${failCount} 個\`);

    // 通知前端同步完成
    await notifyClients({
      type: 'SYNC_COMPLETE',
      successCount,
      failCount,
      totalCount: operations.length
    });

  } catch (error) {
    console.error('[SW] 同步離線操作失敗:', error);
  }
}

/**
 * 通知所有客戶端
 * @param {Object} message - 訊息物件
 * @returns {Promise<void>}
 */
async function notifyClients(message) {
  try {
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(client => {
      client.postMessage(message);
    });
    console.log('[SW] 已通知', clients.length, '個客戶端:', message.type);
  } catch (error) {
    console.error('[SW] 通知客戶端失敗:', error);
  }
}

/**
 * 訊息處理
 * 允許頁面與 Service Worker 通訊
 */
self.addEventListener('message', event => {
  console.log('[SW] 收到訊息:', event.data);
  
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then(cacheNames => {
        return Promise.all(
          cacheNames.map(cacheName => {
            console.log('[SW] 清除快取:', cacheName);
            return caches.delete(cacheName);
          })
        );
      }).then(() => {
        console.log('[SW] 所有快取已清除');
        event.ports[0].postMessage({ success: true });
      })
    );
  }
  
  if (event.data && event.data.type === 'GET_VERSION') {
    event.ports[0].postMessage({ version: CACHE_NAME });
  }
});

console.log('[SW] Service Worker 指令碼已載入');
`;

	return new Response(swScript, {
		status: 200,
		headers: {
			'Content-Type': 'application/javascript; charset=utf-8',
			'Cache-Control': 'no-cache, no-store, must-revalidate',
			'Service-Worker-Allowed': '/',
			'Access-Control-Allow-Origin': '*',
		},
	});
}

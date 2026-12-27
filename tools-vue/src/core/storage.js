import { openDB } from 'idb'

const DB_NAME = 'moyouqian-markdown-writer'
const DB_VERSION = 1

let databasePromise

function database() {
  if (!globalThis.indexedDB) {
    return Promise.reject(new Error('当前浏览器不支持 IndexedDB'))
  }
  if (!databasePromise) {
    databasePromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('docs')) {
          db.createObjectStore('docs', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('assets')) {
          const assets = db.createObjectStore('assets', { keyPath: 'id' })
          assets.createIndex('docId', 'docId', { unique: false })
        }
      },
      blocked() {
        databasePromise = undefined
      },
      terminated() {
        databasePromise = undefined
      },
    }).catch((error) => {
      databasePromise = undefined
      throw error
    })
  }
  return databasePromise
}

export async function listDocuments() {
  const db = await database()
  const docs = await db.getAll('docs')
  return docs.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
}

export async function saveDocument(doc) {
  const db = await database()
  const plain = JSON.parse(JSON.stringify({
    ...doc,
    assets: Array.isArray(doc.assets) ? doc.assets : [],
  }))
  await db.put('docs', plain)
}

export async function deleteDocument(id) {
  const db = await database()
  const transaction = db.transaction(['docs', 'assets'], 'readwrite')
  await transaction.objectStore('docs').delete(id)
  const keys = await transaction.objectStore('assets').index('docId').getAllKeys(id)
  for (const key of keys) {
    await transaction.objectStore('assets').delete(key)
  }
  await transaction.done
}

export async function saveAssetBlob(docId, assetId, blob) {
  const db = await database()
  await db.put('assets', { id: assetId, docId, blob })
}

export async function getAssetBlob(assetId) {
  const db = await database()
  const record = await db.get('assets', assetId)
  return record?.blob ?? null
}

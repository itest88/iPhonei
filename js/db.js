// طبقة قاعدة البيانات: IndexedDB محلياً على الجهاز (لا يغادر أي شيء جوالك، إلا إذا فعّلت صندوق الرسائل في inbox.js).
const DB_NAME = 'masrofati';
const DB_VERSION = 1;

export const STORES = ['accounts', 'cards', 'categories', 'merchants', 'transactions', 'budgets', 'receipts', 'settings'];

let dbp = null;

export function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const mk = (name, opts, idx = []) => {
        if (db.objectStoreNames.contains(name)) return;
        const s = db.createObjectStore(name, opts);
        idx.forEach(([n, k, o]) => s.createIndex(n, k, o || {}));
      };
      mk('accounts', { keyPath: 'id' });
      mk('cards', { keyPath: 'id' }, [['accountId', 'accountId']]);
      mk('categories', { keyPath: 'id' }, [['parentId', 'parentId'], ['kind', 'kind']]);
      mk('merchants', { keyPath: 'id' }, [['categoryId', 'categoryId']]);
      mk('transactions', { keyPath: 'id' }, [
        ['date', 'date'],
        ['accountId', 'accountId'],
        ['categoryId', 'categoryId'],
        ['merchantId', 'merchantId'],
        ['smsHash', 'smsHash'],
      ]);
      mk('budgets', { keyPath: 'id' }, [['categoryId', 'categoryId']]);
      mk('receipts', { keyPath: 'id' });
      mk('settings', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

const wrap = (req) =>
  new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });

async function store(name, mode = 'readonly') {
  const db = await openDB();
  return db.transaction(name, mode).objectStore(name);
}

export const db = {
  async all(name) {
    return wrap((await store(name)).getAll());
  },
  async get(name, id) {
    return wrap((await store(name)).get(id));
  },
  async put(name, obj) {
    await wrap((await store(name, 'readwrite')).put(obj));
    return obj;
  },
  async del(name, id) {
    return wrap((await store(name, 'readwrite')).delete(id));
  },
  async byIndex(name, index, value) {
    return wrap((await store(name)).index(index).getAll(value));
  },
  /** كتابة عدة سجلات في عدة جداول ضمن معاملة واحدة ذرية */
  async batch(ops) {
    const dbi = await openDB();
    const names = [...new Set(ops.map((o) => o.store))];
    return new Promise((resolve, reject) => {
      const tx = dbi.transaction(names, 'readwrite');
      ops.forEach((o) => {
        const s = tx.objectStore(o.store);
        if (o.op === 'del') s.delete(o.id);
        else if (o.op === 'clear') s.clear();
        else s.put(o.value);
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  },
  async getSetting(key, def = null) {
    const r = await this.get('settings', key);
    return r ? r.value : def;
  },
  async setSetting(key, value) {
    return this.put('settings', { key, value });
  },
  async exportAll() {
    const out = { app: 'masrofati', version: DB_VERSION, exportedAt: new Date().toISOString(), data: {} };
    for (const s of STORES) out.data[s] = await this.all(s);
    return out;
  },
  async importAll(backup) {
    if (!backup || backup.app !== 'masrofati' || !backup.data) throw new Error('ملف النسخة الاحتياطية غير صالح');
    for (const s of ['accounts', 'categories', 'transactions']) {
      if (!Array.isArray(backup.data[s])) throw new Error('الملف ناقص: ' + s);
    }
    const ops = [];
    for (const s of STORES) {
      ops.push({ store: s, op: 'clear' });
      (backup.data[s] || []).forEach((v) => ops.push({ store: s, value: v }));
    }
    await this.batch(ops);
  },
  async wipe() {
    await this.batch(STORES.map((s) => ({ store: s, op: 'clear' })));
  },
};

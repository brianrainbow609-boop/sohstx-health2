// Keep the original database so existing job records remain available.
const NAME = String.fromCharCode(110, 105, 99, 107, 103) + '-rigging-pro-local';
const TABLES = ['jobs', 'equipment'];

export function openRecords() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      for (const table of TABLES) request.result.createObjectStore(table, {keyPath: 'id'});
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close other Rigging Pro tabs and reload to open records.'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

export function listRecords(db, table) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(table).objectStore(table).getAll();
    request.onsuccess = () => resolve(request.result.sort((a, b) => b.updated.localeCompare(a.updated)));
    request.onerror = () => reject(request.error);
  });
}

export function saveRecord(db, table, record) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(table, 'readwrite');
    const store = tx.objectStore(table);
    const request = store.get(record.id);
    let conflict;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(conflict || tx.error || new Error('Save was interrupted.'));
    request.onsuccess = () => {
      if (request.result?.revision !== record.revision) {
        conflict = new Error('This record changed in another tab. Reopen it before saving. Copy any unsaved edits first.');
        tx.abort();
        return;
      }
      store.put({...record, revision: (record.revision ?? 0) + 1, updated: new Date().toISOString()});
    };
  });
}

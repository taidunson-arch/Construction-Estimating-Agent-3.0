import type { Drawing } from "./drawings";
function store<T>(action: (tx: IDBTransaction, done: (v: T) => void) => void) {
  return new Promise<T>((resolve, reject) => {
    const req = indexedDB.open("cascadia-drawing-sets", 1);
    req.onupgradeneeded = () => {
      req.result
        .createObjectStore("sets", { keyPath: "id" })
        .createIndex("job", "pursuit");
      req.result.createObjectStore("files");
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(["sets", "files"], "readwrite");
      let value: T;
      tx.oncomplete = () => {
        db.close();
        resolve(value);
      };
      tx.onabort = () => {
        db.close();
        reject(
          tx.error ?? Error("A newer copy exists. Reload before editing."),
        );
      };
      action(tx, (v) => (value = v));
    };
  });
}
export const list = (job: number) =>
  store<Drawing[]>((tx, done) => {
    const q = tx.objectStore("sets").index("job").getAll(job);
    q.onsuccess = () => done(q.result);
  });
export const read = (id: string) =>
  store<Blob>((tx, done) => {
    const q = tx.objectStore("files").get(id);
    q.onsuccess = () => done(q.result);
  });
export const put = (d: Drawing, file?: Blob) =>
  store<void>((tx, done) => {
    const sets = tx.objectStore("sets");
    const q = sets.get(d.id);
    q.onsuccess = () => {
      if ((q.result?.version ?? 0) !== d.version - 1) {
        tx.abort();
        return;
      }
      sets.put(d);
      if (file) tx.objectStore("files").put(file, d.id);
      done();
    };
  });
export const remove = (id: string) =>
  store<void>((tx, done) => {
    tx.objectStore("sets").delete(id);
    tx.objectStore("files").delete(id);
    done();
  });

import type { TaskAttachment } from "../types";
import { storageKey } from "./storage";

export interface ExtractedAttachment extends TaskAttachment {
  text: string;
}

const DB_NAME = storageKey("files");
const STORE = "extracted_text";

function openDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveAttachmentText(attachment: ExtractedAttachment) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(attachment.text, attachment.id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
}

export async function deleteAttachmentText(id: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
}

export async function loadAttachmentText(id: string) {
  const db = await openDb();
  const text = await new Promise<string>((resolve, reject) => {
    const transaction = db.transaction(STORE, "readonly");
    const request = transaction.objectStore(STORE).get(id);
    request.onsuccess = () => resolve(String(request.result ?? ""));
    request.onerror = () => reject(request.error);
  });
  db.close();
  return text;
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.includes(",") ? result.split(",")[1] : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function extractAttachment(file: File): Promise<ExtractedAttachment> {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("单个附件请控制在 10 MB 以内");
  }
  const dataBase64 = await fileToBase64(file);
  const endpoint =
    import.meta.env.VITE_FILES_EXTRACT_URL || "/api/files/extract";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: file.name,
      mime: file.type,
      dataBase64
    })
  });
  const data = (await response.json().catch(() => ({}))) as {
    file_id?: string;
    name?: string;
    mime?: string;
    text?: string;
    excerpt?: string;
    truncated?: boolean;
    error?: string;
  };
  if (!response.ok || !data.file_id || !data.text) {
    throw new Error(data.error || "附件读取失败");
  }
  return {
    id: data.file_id,
    name: data.name || file.name,
    mime: data.mime || file.type,
    size: file.size,
    text: data.text,
    excerpt: data.excerpt || data.text.slice(0, 600),
    truncated: Boolean(data.truncated)
  };
}

export function attachmentPromptContext(
  attachments: ExtractedAttachment[]
) {
  if (!attachments.length) return "无附件";
  return attachments
    .map(
      (file, index) =>
        `附件 ${index + 1}《${file.name}》\n${file.text.slice(0, 12000)}`
    )
    .join("\n\n");
}

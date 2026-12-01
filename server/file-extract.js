import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse/lib/pdf-parse.js");
const mammoth = require("mammoth");

const MAX_TEXT = 30000;

export async function extractFileText({ name, mime, dataBase64 }) {
  if (!name || !dataBase64) throw new Error("缺少文件内容");
  const buffer = Buffer.from(dataBase64, "base64");
  if (buffer.length > 10 * 1024 * 1024) throw new Error("文件超过 10 MB 限制");

  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  let text = "";
  if (["txt", "md", "markdown"].includes(ext) || mime.startsWith("text/")) {
    text = buffer.toString("utf8");
  } else if (ext === "pdf" || mime === "application/pdf") {
    const parsed = await pdfParse(buffer);
    text = parsed.text ?? "";
  } else if (
    ext === "docx" ||
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const result = await mammoth.extractRawText({ buffer });
    text = result.value ?? "";
  } else {
    throw new Error("暂不支持这个文件类型，请上传 PDF、DOCX、TXT 或 Markdown");
  }

  const normalized = text.replace(/\u0000/g, "").trim();
  if (!normalized) throw new Error("没有从文件中提取到可用文字");
  return {
    file_id: randomUUID(),
    name,
    mime,
    pages: 0,
    text: normalized.slice(0, MAX_TEXT),
    excerpt: normalized.slice(0, 600),
    truncated: normalized.length > MAX_TEXT
  };
}

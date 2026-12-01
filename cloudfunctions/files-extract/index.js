const { randomUUID } = require("node:crypto");
const pdfParse = require("pdf-parse/lib/pdf-parse.js");
const mammoth = require("mammoth");

const MAX_TEXT = 30000;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};

exports.main = async (event) => {
  if ((event.httpMethod ?? "POST") === "OPTIONS") {
    return {
      statusCode: 204,
      headers: corsHeaders,
      body: ""
    };
  }
  if ((event.httpMethod ?? "POST") !== "POST") return response(405, { error: "Method Not Allowed" });
  try {
    const body = parseBody(event);
    const name = String(body.name ?? "");
    const mime = String(body.mime ?? "");
    const dataBase64 = String(body.dataBase64 ?? "");
    if (!name || !dataBase64) throw new Error("缺少文件内容");
    const buffer = Buffer.from(dataBase64, "base64");
    if (buffer.length > 10 * 1024 * 1024) throw new Error("文件超过 10 MB 限制");
    const ext = name.split(".").pop()?.toLowerCase() ?? "";
    let text = "";
    if (["txt", "md", "markdown"].includes(ext) || mime.startsWith("text/")) {
      text = buffer.toString("utf8");
    } else if (ext === "pdf" || mime === "application/pdf") {
      text = (await pdfParse(buffer)).text ?? "";
    } else if (
      ext === "docx" ||
      mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      text = (await mammoth.extractRawText({ buffer })).value ?? "";
    } else {
      throw new Error("暂不支持这个文件类型，请上传 PDF、DOCX、TXT 或 Markdown");
    }
    const normalized = text.replace(/\u0000/g, "").trim();
    if (!normalized) throw new Error("没有从文件中提取到可用文字");
    return response(200, {
      file_id: randomUUID(),
      name,
      mime,
      pages: 0,
      text: normalized.slice(0, MAX_TEXT),
      excerpt: normalized.slice(0, 600),
      truncated: normalized.length > MAX_TEXT
    });
  } catch (error) {
    return response(400, {
      error: error instanceof Error ? error.message : "文件读取失败"
    });
  }
};

function parseBody(event) {
  const raw = event.body;
  if (typeof raw === "string") {
    return JSON.parse(event.isBase64Encoded ? Buffer.from(raw, "base64").toString("utf8") : raw);
  }
  return raw ?? {};
}

function response(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders
    },
    body: JSON.stringify(body)
  };
}

import { extractFileText } from "../../server/file-extract.js";

export const config = {
  runtime: "nodejs"
};

export default async function handler(request: Request) {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  try {
    const body = (await request.json()) as {
      name?: string;
      mime?: string;
      dataBase64?: string;
    };
    const result = await extractFileText({
      name: body.name ?? "",
      mime: body.mime ?? "",
      dataBase64: body.dataBase64 ?? ""
    });
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "文件读取失败"
      }),
      {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8" }
      }
    );
  }
}

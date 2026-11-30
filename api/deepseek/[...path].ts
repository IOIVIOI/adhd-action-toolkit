export const config = {
  runtime: "edge"
};

const upstreamBase = "https://api.deepseek.com";

export default async function handler(request: Request) {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return new Response("DeepSeek is not configured", { status: 503 });
  }

  const incomingUrl = new URL(request.url);
  const upstreamPath = incomingUrl.pathname.replace(/^\/api\/deepseek/, "");
  const upstreamUrl = `${upstreamBase}${upstreamPath}${incomingUrl.search}`;

  try {
    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: await request.text()
    });

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type":
          upstream.headers.get("content-type") ?? "application/json"
      }
    });
  } catch {
    return new Response("Upstream request failed", { status: 502 });
  }
}

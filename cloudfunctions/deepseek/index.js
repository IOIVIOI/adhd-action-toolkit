const upstreamUrl = "https://api.deepseek.com/chat/completions";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};

exports.main = async (event) => {
  const method =
    event.httpMethod ?? event.requestContext?.httpMethod ?? "POST";

  if (method === "OPTIONS") {
    return {
      statusCode: 204,
      headers: corsHeaders,
      body: ""
    };
  }

  if (method !== "POST") {
    return response(405, { error: "Method Not Allowed" });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return response(503, { error: "DeepSeek is not configured" });
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: normalizeBody(event)
    });

    return {
      statusCode: upstream.status,
      headers: {
        "Content-Type":
          upstream.headers.get("content-type") ?? "application/json",
        ...corsHeaders
      },
      body: await upstream.text()
    };
  } catch {
    return response(502, { error: "Upstream request failed" });
  }
};

function normalizeBody(event) {
  const raw = event.body;
  if (typeof raw === "string") {
    return event.isBase64Encoded
      ? Buffer.from(raw, "base64").toString("utf8")
      : raw;
  }
  return JSON.stringify(raw ?? {});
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

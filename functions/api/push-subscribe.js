/* InversiónIA F114: registro seguro de suscripciones.
   No envía avisos ni consulta precios. */

const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });

async function hash(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map(x => x.toString(16).padStart(2, "0"))
    .join("");
}

function validEndpoint(raw) {
  if (typeof raw !== "string" || raw.length > 2048)
    return false;

  try {
    const u = new URL(raw);
    const host = u.hostname;

    return u.protocol === "https:" &&
      !u.username && !u.password &&
      (
        host === "fcm.googleapis.com" ||
        host === "updates.push.services.mozilla.com" ||
        host === "push.services.mozilla.com" ||
        host.endsWith(".push.apple.com") ||
        host.endsWith(".notify.windows.com")
      );
  } catch {
    return false;
  }
}

async function handler({ request, env }) {
  if (!env.PUSH_SUBSCRIPTIONS ||
      !env.PUSH_PAIRING_TOKEN) {
    return json({
      message: "Servidor no configurado."
    }, 503);
  }

  if (request.headers.get("Origin") !==
      new URL(request.url).origin) {
    return json({
      message: "Origen no autorizado."
    }, 403);
  }

  const expected = await hash(
    String(env.PUSH_PAIRING_TOKEN)
  );

  const provided = await hash(
    request.headers.get(
      "X-InversionIA-Pairing"
    ) || ""
  );

  if (expected !== provided) {
    return json({
      message: "Código de vinculación incorrecto."
    }, 403);
  }

  if (!/application\/json/i.test(
      request.headers.get("content-type") || ""
  )) {
    return json({
      message: "Se requiere JSON."
    }, 415);
  }

  if (Number(request.headers.get(
      "content-length") || 0) > 8192) {
    return json({
      message: "Solicitud demasiado grande."
    }, 413);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      message: "JSON incorrecto."
    }, 400);
  }

  if (!validEndpoint(body?.endpoint)) {
    return json({
      message: "Endpoint push no admitido."
    }, 400);
  }

  const key = "push:" +
    await hash(body.endpoint);

  if (request.method === "DELETE") {
    await env.PUSH_SUBSCRIPTIONS.delete(key);
    return json({ ok: true });
  }

  if (!body?.keys ||
      !/^[-_A-Za-z0-9]{50,200}$/.test(
        body.keys.p256dh || ""
      ) ||
      !/^[-_A-Za-z0-9]{12,100}$/.test(
        body.keys.auth || ""
      )) {
    return json({
      message: "Claves de suscripción no válidas."
    }, 400);
  }

  const safe = {
    endpoint: body.endpoint,
    expirationTime: null,
    keys: {
      p256dh: body.keys.p256dh,
      auth: body.keys.auth
    },
    createdAt: new Date().toISOString()
  };

  await env.PUSH_SUBSCRIPTIONS.put(
    key, JSON.stringify(safe)
  );

  return json({ ok: true });
}

export function onRequestPost(context) {
  return handler(context);
}

export function onRequestDelete(context) {
  return handler(context);
}


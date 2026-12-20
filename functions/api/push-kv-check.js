export function onRequestGet({ env }) {
  const kv = env.PUSH_SUBSCRIPTIONS;

  return Response.json({
    conexionKV: kv &&
      typeof kv.get === "function" &&
      typeof kv.put === "function"
      ? "CONECTADA"
      : "NO CONECTADA"
  }, {
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

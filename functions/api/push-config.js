/* InversiónIA F114: clave pública y estado del servidor;
   nunca expone secretos. */
export async function onRequestGet({env}) {
  const publicKey=String(env.VAPID_PUBLIC_KEY||'').trim();
  const ready=/^[A-Za-z0-9_-]{80,90}$/.test(publicKey)&&!!env.PUSH_PAIRING_TOKEN&&!!env.PUSH_SUBSCRIPTIONS;
  return Response.json(ready?{ready:true,publicKey}:{ready:false,message:'Falta configurar VAPID_PUBLIC_KEY, PUSH_PAIRING_TOKEN o el binding KV PUSH_SUBSCRIPTIONS en Cloudflare.'},{status:ready?200:503,headers:{'Cache-Control':'no-store'}});
}

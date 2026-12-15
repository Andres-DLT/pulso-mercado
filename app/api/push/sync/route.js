import { pushConfigured, syncSubscription, removeSubscription, validSubscription } from '@/lib/push';
import { json } from '@/lib/http';

export const dynamic = 'force-dynamic';

async function body(req) {
  const text = await req.text();
  if (text.length > 64_000) throw Object.assign(new Error('Petición demasiado grande'), { status: 413 });
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw Object.assign(new Error('JSON inválido'), { status: 400 });
  }
}

// El navegador envía su suscripción push y sus alertas; recibe las que el servidor ya disparó.
// Solo se devuelven al cliente los errores esperados; el resto se registra en el servidor.
function failure(e) {
  if (e?.status) return json({ error: e.message }, { status: e.status });
  console.error('[push/sync]', e);
  return json({ error: 'No se pudieron sincronizar los avisos' }, { status: 502 });
}

export async function POST(req) {
  if (!pushConfigured()) return json({ error: 'Avisos push no configurados' }, { status: 503 });
  try {
    const { subscription, alerts } = await body(req);
    if (!validSubscription(subscription)) return json({ error: 'Suscripción inválida' }, { status: 400 });
    return json({ fired: await syncSubscription(subscription, alerts) });
  } catch (e) {
    return failure(e);
  }
}

export async function DELETE(req) {
  if (!pushConfigured()) return json({ ok: true });
  try {
    const { endpoint } = await body(req);
    if (typeof endpoint !== 'string') return json({ error: 'endpoint requerido' }, { status: 400 });
    await removeSubscription(endpoint);
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}

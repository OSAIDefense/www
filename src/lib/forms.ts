export type FormKind = 'signup' | 'coalition' | 'story' | 'contact' | 'partner';

export interface SubmitResult {
  ok: boolean;
  message: string;
}

/**
 * Posts a form to the configured endpoint. The endpoint is the forms Worker
 * in services/forms (or anything that speaks the same JSON contract).
 * Nothing here ever reports success unless the server said so.
 */
export async function submitForm(
  endpoint: string | undefined,
  kind: FormKind,
  data: Record<string, unknown>,
): Promise<SubmitResult> {
  if (!endpoint) {
    return { ok: false, message: 'Online forms are not switched on yet. Please check back soon.' };
  }
  try {
    const res = await fetch(`${endpoint.replace(/\/$/, '')}/submit/${kind}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...data, page: location.pathname }),
    });
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) {
      return { ok: false, message: body.message ?? 'Something went wrong. Please try again.' };
    }
    return { ok: true, message: body.message ?? 'Thank you. We received your submission.' };
  } catch {
    return { ok: false, message: 'We could not reach the server. Check your connection and try again.' };
  }
}

export function track(event: string, props?: Record<string, string>) {
  const w = window as unknown as { plausible?: (e: string, o?: { props?: Record<string, string> }) => void };
  w.plausible?.(event, props ? { props } : undefined);
}

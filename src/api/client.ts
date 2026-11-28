/** API settings and requests for the laptop-hosted FastAPI server. */

// Replace with the Phone URL printed by the server on startup.
export const API_BASE_URL = 'http://192.168.1.23:8000';

let activeBaseUrl = API_BASE_URL;

export function setApiBaseUrl(baseUrl: string): void {
  activeBaseUrl = baseUrl.replace(/\/+$/, '');
}

export type PredictionResponse = {
  label: string;
  display_name: string;
  confidence: number;
  low_confidence: boolean;
  top_k: Array<{ label: string; confidence: number }>;
  heatmap: string | null;
  explanation: string;
  inference_ms: number;
};

async function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await operation(controller.signal);
  } catch (cause) {
    if (controller.signal.aborted) {
      throw new Error('Server took too long. Is it running?');
    }
    throw new Error("Can't reach server. Check Wi-Fi and the server address.");
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function checkServer(): Promise<boolean> {
  try {
    return await withTimeout(async (signal) => {
      const response = await fetch(`${activeBaseUrl}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      });
      return response.ok;
    },
      4_000,
    );
  } catch {
    return false;
  }
}

export async function predictLeaf(imageUri: string): Promise<PredictionResponse> {
  const form = new FormData();
  // React Native reads this object as a local file; leave Content-Type unset so
  // fetch adds the multipart boundary automatically.
  form.append('file', {
    uri: imageUri,
    name: 'leaf.jpg',
    type: 'image/jpeg',
  } as unknown as Blob);

  const { response, body } = await withTimeout(async (signal) => {
    const response = await fetch(`${activeBaseUrl}/predict`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: form,
      signal,
    });
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    return { response, body };
  },
    60_000,
  );

  if (!response.ok) {
    const detail = typeof body === 'object' && body !== null && 'detail' in body
      ? (body as { detail?: unknown }).detail
      : null;
    throw new Error(typeof detail === 'string' ? detail : `Server returned ${response.status}.`);
  }

  if (typeof body !== 'object' || body === null) {
    throw new Error('The server returned an invalid response.');
  }
  return body as PredictionResponse;
}

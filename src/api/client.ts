/** API settings and requests for the laptop-hosted FastAPI server. */

import { Platform } from 'react-native';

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

async function sendImage(imageUri: string, endpoint: '/validate-image' | '/predict'): Promise<unknown> {
  const form = new FormData();
  if (Platform.OS === 'web') {
    // Browsers require a Blob or File for a multipart upload.
    const imageResponse = await fetch(imageUri);
    if (!imageResponse.ok) throw new Error('Could not read the selected photo.');
    const blob = await imageResponse.blob();
    const extension = blob.type === 'image/png' ? 'png' : 'jpg';
    form.append('file', blob, `leaf.${extension}`);
  } else {
    // React Native's fetch resolves the local URI into a file upload.
    form.append('file', {
      uri: imageUri,
      name: 'leaf.jpg',
      type: 'image/jpeg',
    } as unknown as Blob);
  }
  // Let fetch set the multipart Content-Type and boundary.

  const { response, body } = await withTimeout(async (signal) => {
    const response = await fetch(`${activeBaseUrl}${endpoint}`, {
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
    if (typeof detail === 'string') throw new Error(detail);
    if (response.status === 422) {
      throw new Error('The server could not read the photo upload. Select the photo again and retry.');
    }
    throw new Error(`Server returned ${response.status}.`);
  }

  if (typeof body !== 'object' || body === null) {
    throw new Error('The server returned an invalid response.');
  }
  return body;
}

export async function validateLeafImage(imageUri: string): Promise<void> {
  const result = await sendImage(imageUri, '/validate-image');
  if (!(typeof result === 'object' && result !== null && 'valid' in result && result.valid === true)) {
    throw new Error('The server could not validate the photo. Please try again.');
  }
}

export async function predictLeaf(imageUri: string): Promise<PredictionResponse> {
  return await sendImage(imageUri, '/predict') as PredictionResponse;
}

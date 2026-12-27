# AgroCare

Expo and React Native mobile app for crop leaf disease prediction with an explainable AI result.

## Run the app

1. Install Node.js (20.19.x or newer) and Expo Go on your phone.
2. In this folder, run `npm install` and then `npx expo start`.
3. Put the phone and laptop on the same Wi-Fi and scan the Expo QR code.
4. Set the laptop URL in `src/api/client.ts` (`API_BASE_URL`) or open the app settings and enter the Phone URL printed by the server.

The server must listen on a LAN interface (for example `0.0.0.0`), and the laptop firewall must allow its port. `localhost` or `127.0.0.1` on the phone refers to the phone, not the laptop. HTTP is enabled for a local-network development server; use HTTPS for a deployed server.

After changing the Android cleartext or iOS local-network config in `app.json`, rebuild the native app. Expo Go cannot apply native configuration changes at runtime.

## Model API contract

AgroCare checks `GET /health` and sends a `POST /predict` multipart request with one image field named `file`. The response fields are:

```json
{
  "label": "Tomato_Late_blight",
  "display_name": "Tomato - Late blight",
  "confidence": 0.93,
  "low_confidence": false,
  "top_k": [{"label": "Tomato_Late_blight", "confidence": 0.93}],
  "heatmap": null,
  "explanation": "DenseNet121 prediction. Grad-CAM explanation is not connected yet.",
  "inference_ms": 120
}
```

The server runs DenseNet121 on the CPU and maps outputs using `crop-disease-app/server/weights/densenet121_class_names.json`. The classifier confidence threshold is currently `0.70`. Its training/validation accuracy may not predict accuracy on field photos, and the model always selects one of its 10 tomato classes—even for a non-tomato or non-leaf photo. Test real phone photos before relying on results. Grad-CAM is not connected yet, so `heatmap` is currently `null`.

The app shows `display_name`, confidence, explanation, and a heatmap if the server later returns a data URI. Errors use the server's `detail` message.

The server address is saved on the device. The leaf image is sent only to that configured server.

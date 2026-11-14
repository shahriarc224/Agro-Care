# AgroCare

Expo and React Native mobile app for crop leaf disease prediction with an explainable AI result.

## Run the app

1. Install Node.js (20.19.x or newer) and Expo Go on your phone.
2. In this folder, run `npm install` and then `npx expo start`.
3. Put the phone and laptop on the same Wi-Fi and scan the Expo QR code.
4. In AgroCare, open the settings button and enter the laptop's LAN address, such as `http://192.168.1.10:8000`, and the model route (default `/predict`).

The server must listen on a LAN interface (for example `0.0.0.0`), and the laptop firewall must allow its port. `localhost` or `127.0.0.1` on the phone refers to the phone, not the laptop. HTTP is enabled for a local-network development server; use HTTPS for a deployed server.

## Model API contract

AgroCare sends a `POST` multipart request to `{server address}{endpoint}` with the image in a field named `file`. The endpoint should return JSON with a disease label in one of `disease`, `prediction`, `class`, or `label`. Optional fields:

```json
{
  "disease": "Tomato___Early_blight",
  "confidence": 0.94,
  "explanation": "Dark concentric lesions are visible on the leaf.",
  "heatmap": "data:image/png;base64,..."
}
```

`confidence` or `probability` can be a fraction from 0 to 1 or a percentage from 0 to 100. A heatmap can be supplied as `heatmap`, `heatmap_url`, `heatmap_base64`, or `explanation_image`, as a URL or base64 image. Error responses can include a `detail` or `error` field.

The server address and endpoint are saved on the device. The leaf image is sent only to that configured endpoint.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ImageBackground,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type LeafImage = { uri: string; name: string; mimeType: string };
type Prediction = {
  disease: string;
  confidence?: number;
  explanation?: string;
  heatmap?: string;
};

const GREEN = '#276749';
const DEFAULT_SERVER = 'http://192.168.1.100:8000';

function normalizePrediction(data: Record<string, unknown>): Prediction {
  const rawConfidence = data.confidence ?? data.probability;
  let confidence = typeof rawConfidence === 'number' ? rawConfidence : undefined;
  if (confidence !== undefined && confidence > 1) confidence /= 100;
  const heatmap = data.heatmap ?? data.heatmap_url ?? data.heatmap_base64 ?? data.explanation_image;
  return {
    disease: String(data.disease ?? data.prediction ?? data.class ?? data.label ?? ''),
    confidence,
    explanation: data.explanation == null
      ? data.reason == null ? undefined : String(data.reason)
      : String(data.explanation),
    heatmap: heatmap == null ? undefined : String(heatmap),
  };
}

export default function App() {
  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER);
  const [endpoint, setEndpoint] = useState('/predict');
  const [draftUrl, setDraftUrl] = useState(DEFAULT_SERVER);
  const [draftEndpoint, setDraftEndpoint] = useState('/predict');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [image, setImage] = useState<LeafImage | null>(null);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet(['server_url', 'prediction_endpoint']).then((values) => {
      const savedUrl = values[0][1];
      const savedEndpoint = values[1][1];
      if (savedUrl) setServerUrl(savedUrl);
      if (savedEndpoint) setEndpoint(savedEndpoint);
    }).catch(() => undefined);
  }, []);

  const openSettings = () => {
    setDraftUrl(serverUrl);
    setDraftEndpoint(endpoint);
    setSettingsOpen(true);
  };

  const saveSettings = async () => {
    const nextUrl = draftUrl.trim().replace(/\/+$/, '');
    const nextEndpoint = draftEndpoint.trim().startsWith('/')
      ? draftEndpoint.trim()
      : `/${draftEndpoint.trim() || 'predict'}`;
    if (!/^https?:\/\//i.test(nextUrl)) {
      Alert.alert('Check the address', 'Include http:// or https:// in the server address.');
      return;
    }
    await AsyncStorage.multiSet([
      ['server_url', nextUrl],
      ['prediction_endpoint', nextEndpoint],
    ]);
    setServerUrl(nextUrl);
    setEndpoint(nextEndpoint);
    setSettingsOpen(false);
  };

  const chooseImage = async (source: 'camera' | 'library') => {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera access needed', 'Allow camera access to take a leaf photo.');
        return;
      }
    }
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setImage({
      uri: asset.uri,
      name: asset.fileName ?? `leaf-${Date.now()}.jpg`,
      mimeType: asset.mimeType ?? 'image/jpeg',
    });
    setPrediction(null);
    setError(null);
  };

  const analyzeLeaf = async () => {
    if (!image || loading) return;
    setLoading(true);
    setError(null);
    setPrediction(null);
    try {
      const form = new FormData();
      form.append('file', {
        uri: image.uri,
        name: image.name,
        type: image.mimeType,
      } as unknown as Blob);
      const response = await fetch(`${serverUrl}${endpoint}`, {
        method: 'POST',
        body: form,
        headers: { Accept: 'application/json' },
      });
      const body = await response.json();
      if (!response.ok) {
        const detail = typeof body === 'object' && body
          ? (body.detail ?? body.error)
          : null;
        throw new Error(String(detail ?? `Server returned ${response.status}.`));
      }
      if (typeof body !== 'object' || body === null) {
        throw new Error('The model server returned an unexpected response.');
      }
      const result = normalizePrediction(body as Record<string, unknown>);
      if (!result.disease) {
        throw new Error('Response is missing a disease, prediction, class, or label field.');
      }
      setPrediction(result);
    } catch (cause) {
      const details = cause instanceof Error ? cause.message : 'Unknown network error.';
      setError(`Could not reach the model server. Check that your phone and laptop are on the same Wi-Fi and the address is correct. ${details}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <View style={styles.topBar}>
        <View style={styles.brand}>
          <View style={styles.brandMark}><Text style={styles.brandLeaf}>✳</Text></View>
          <Text style={styles.brandName}>AgroCare</Text>
        </View>
        <Pressable onPress={openSettings} style={styles.settingsButton} accessibilityRole="button" accessibilityLabel="Configure model server">
          <Text style={styles.settingsIcon}>☷</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>YOUR FIELD HEALTH, AT A GLANCE</Text>
          <Text style={styles.subtitle}>Scan a leaf to identify disease and see what the model noticed.</Text>
        </View>

        <View style={styles.imageCard}>
          {image ? (
            <ImageBackground source={{ uri: image.uri }} style={styles.imagePreview} imageStyle={styles.previewImage}>
              <View style={styles.photoTag}><Text style={styles.photoTagText}>LEAF PHOTO</Text></View>
            </ImageBackground>
          ) : (
            <View style={styles.imageEmpty}>
              <View style={styles.illustrationCircle}><Text style={styles.illustrationLeaf}>❧</Text></View>
              <Text style={styles.emptyTitle}>Add a clear photo of one leaf</Text>
              <Text style={styles.emptySubtitle}>Keep the leaf centered and in focus</Text>
            </View>
          )}
          <View style={styles.imageActions}>
            <Pressable style={styles.outlineButton} onPress={() => chooseImage('camera')} accessibilityRole="button">
              <Text style={styles.buttonGlyph}>◉</Text><Text style={styles.outlineText}>Take photo</Text>
            </Pressable>
            <Pressable style={styles.outlineButton} onPress={() => chooseImage('library')} accessibilityRole="button">
              <Text style={styles.buttonGlyph}>▧</Text><Text style={styles.outlineText}>Upload</Text>
            </Pressable>
            <Pressable
              style={[styles.outlineButton, styles.rejectButton, !image && styles.rejectButtonDisabled]}
              onPress={() => {
                setImage(null);
                setPrediction(null);
                setError(null);
              }}
              disabled={!image}
              accessibilityRole="button"
              accessibilityLabel="Reject photo"
            >
              <Text style={[styles.rejectGlyph, !image && styles.rejectDisabledText]}>×</Text>
              <Text style={[styles.rejectText, !image && styles.rejectDisabledText]}>Reject photo</Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          style={[styles.analyzeButton, (!image || loading) && styles.buttonDisabled]}
          onPress={analyzeLeaf}
          disabled={!image || loading}
          accessibilityRole="button"
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.sparkle}>✦</Text>}
          <Text style={styles.analyzeText}>{loading ? 'Analyzing leaf…' : 'Analyze leaf'}</Text>
        </Pressable>

        {error ? <View style={styles.errorCard}><Text style={styles.errorIcon}>!</Text><Text style={styles.errorText}>{error}</Text></View> : null}
        {prediction ? <PredictionCard prediction={prediction} serverUrl={serverUrl} /> : null}

        <View style={styles.connection}>
          <Text style={styles.connectionIcon}>⌁</Text>
          <Text style={styles.connectionLabel}>Local model</Text>
          <Text style={styles.connectionUrl} numberOfLines={1}>{serverUrl}</Text>
        </View>
      </ScrollView>

      <Modal visible={settingsOpen} transparent animationType="fade" onRequestClose={() => setSettingsOpen(false)}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeading}>
              <View><Text style={styles.modalEyebrow}>CONNECTION</Text><Text style={styles.modalTitle}>Model server</Text></View>
              <Pressable onPress={() => setSettingsOpen(false)} accessibilityRole="button" accessibilityLabel="Close settings"><Text style={styles.closeButton}>×</Text></Pressable>
            </View>
            <Text style={styles.fieldLabel}>SERVER ADDRESS</Text>
            <TextInput value={draftUrl} onChangeText={setDraftUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="http://192.168.1.10:8000" style={styles.input} />
            <Text style={[styles.fieldLabel, styles.endpointLabel]}>PREDICTION ENDPOINT</Text>
            <TextInput value={draftEndpoint} onChangeText={setDraftEndpoint} autoCapitalize="none" autoCorrect={false} placeholder="/predict" style={styles.input} />
            <Text style={styles.fieldHint}>Use your laptop’s local IP address. Phone and laptop must share Wi-Fi.</Text>
            <Pressable style={styles.saveButton} onPress={saveSettings}><Text style={styles.saveText}>Save connection</Text></Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function PredictionCard({ prediction, serverUrl }: { prediction: Prediction; serverUrl: string }) {
  const confidence = prediction.confidence == null
    ? null
    : Math.max(0, Math.min(1, prediction.confidence > 1 ? prediction.confidence / 100 : prediction.confidence));
  const heatmap = prediction.heatmap;
  const heatmapUri = heatmap?.startsWith('http')
    ? heatmap
    : heatmap?.startsWith('/')
      ? `${serverUrl}${heatmap}`
      : heatmap
        ? heatmap.startsWith('data:image') ? heatmap : `data:image/png;base64,${heatmap}`
        : null;
  return (
    <View style={styles.resultCard}>
      <View style={styles.sectionLabel}><Text style={styles.sectionIcon}>⌖</Text><Text style={styles.sectionText}>PREDICTION</Text></View>
      <Text style={styles.disease}>{prediction.disease}</Text>
      {confidence !== null ? <>
        <View style={styles.confidenceRow}><Text style={styles.confidenceLabel}>Model confidence</Text><Text style={styles.confidenceValue}>{Math.round(confidence * 100)}%</Text></View>
        <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${confidence * 100}%` }]} /></View>
      </> : null}
      <View style={styles.divider} />
      <View style={styles.sectionLabel}><Text style={styles.sectionIcon}>◎</Text><Text style={styles.sectionText}>WHY THIS RESULT</Text></View>
      <Text style={styles.explanation}>{prediction.explanation || 'The model did not return a written explanation. The heatmap highlights the leaf areas that influenced its prediction.'}</Text>
      {heatmapUri ? <>
        <Image source={{ uri: heatmapUri }} style={styles.heatmap} resizeMode="cover" onError={() => undefined} />
        <Text style={styles.heatmapCaption}>Model attention heatmap</Text>
      </> : null}
      <View style={styles.privacy}><Text style={styles.lock}>♧</Text><Text style={styles.privacyText}>Your photo is sent only to {serverUrl}.</Text></View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F7F8F4' },
  topBar: { height: 58, paddingHorizontal: 22, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#E6F0E5', alignItems: 'center', justifyContent: 'center' },
  brandLeaf: { color: GREEN, fontSize: 21, fontWeight: '700' },
  brandName: { color: '#1E3326', fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  settingsButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#EEF2ED' },
  settingsIcon: { color: '#34513D', fontSize: 25, transform: [{ rotate: '90deg' }] },
  page: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 34, maxWidth: 680, width: '100%', alignSelf: 'center' },
  hero: { marginBottom: 22 },
  eyebrow: { fontSize: 10, letterSpacing: 1.5, fontWeight: '800', color: '#5B8061', marginBottom: 10 },
  subtitle: { marginTop: 10, color: '#68756D', fontSize: 15, lineHeight: 22, maxWidth: 340 },
  imageCard: { borderRadius: 22, backgroundColor: '#FFFFFF', borderColor: '#E6EBE4', borderWidth: 1, overflow: 'hidden' },
  imageEmpty: { height: 228, backgroundColor: '#EFF4EB', alignItems: 'center', justifyContent: 'center' },
  illustrationCircle: { height: 76, width: 76, borderRadius: 28, backgroundColor: '#E1EDDF', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  illustrationLeaf: { fontSize: 45, color: '#5C8B64', lineHeight: 54 },
  emptyTitle: { color: '#42574A', fontSize: 14, fontWeight: '700' },
  emptySubtitle: { color: '#7A877D', fontSize: 12, marginTop: 5 },
  imagePreview: { height: 228, justifyContent: 'flex-start', alignItems: 'flex-end' },
  previewImage: { resizeMode: 'cover' },
  photoTag: { alignSelf: 'flex-end', backgroundColor: 'rgba(24,45,31,0.78)', borderRadius: 8, margin: 12, paddingHorizontal: 10, paddingVertical: 6 },
  photoTagText: { color: 'white', fontWeight: '800', fontSize: 9, letterSpacing: 1 },
  imageActions: { padding: 12, flexDirection: 'row', gap: 7 },
  outlineButton: { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: '#DCE4DB', flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 3 },
  buttonGlyph: { color: GREEN, fontSize: 18 },
  outlineText: { color: '#2B4834', fontSize: 12, fontWeight: '700' },
  rejectButton: { borderColor: '#E6C7C0', backgroundColor: '#FFF8F6' },
  rejectButtonDisabled: { borderColor: '#E5E9E4', backgroundColor: '#F6F7F5' },
  rejectGlyph: { color: '#A44739', fontSize: 19, fontWeight: '700' },
  rejectText: { color: '#963F34', fontSize: 11, fontWeight: '700' },
  rejectDisabledText: { color: '#A8B0A9' },
  analyzeButton: { height: 55, marginTop: 15, backgroundColor: GREEN, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 },
  buttonDisabled: { backgroundColor: '#A6B5A8' },
  sparkle: { color: '#E8F4D9', fontSize: 19 },
  analyzeText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  connection: { marginTop: 18, height: 40, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#EEF2ED', flexDirection: 'row', alignItems: 'center', gap: 8 },
  connectionIcon: { color: '#52715A', fontSize: 20 },
  connectionLabel: { color: '#506057', fontWeight: '700', fontSize: 12 },
  connectionUrl: { flex: 1, textAlign: 'right', color: '#718078', fontSize: 11 },
  resultCard: { marginTop: 20, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E6EBE4', padding: 18 },
  sectionLabel: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionIcon: { color: '#4E825B', fontSize: 17 },
  sectionText: { fontSize: 10, letterSpacing: 1, fontWeight: '800', color: '#55715B' },
  disease: { marginTop: 9, fontSize: 22, lineHeight: 28, fontWeight: '800', color: '#1E3C2C' },
  confidenceRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  confidenceLabel: { color: '#68766E', fontSize: 13 },
  confidenceValue: { color: '#34493A', fontWeight: '800', fontSize: 13 },
  progressTrack: { height: 7, borderRadius: 10, backgroundColor: '#EAF0E9', marginTop: 7, overflow: 'hidden' },
  progressFill: { height: 7, borderRadius: 10, backgroundColor: '#4E9B68' },
  divider: { height: 1, backgroundColor: '#EDF0EB', marginVertical: 18 },
  explanation: { marginTop: 9, fontSize: 13, lineHeight: 20, color: '#58675E' },
  heatmap: { height: 190, width: '100%', borderRadius: 14, marginTop: 15, backgroundColor: '#EFF2ED' },
  heatmapCaption: { marginTop: 7, fontSize: 11, color: '#68766E' },
  privacy: { borderTopWidth: 1, borderTopColor: '#EDF0EB', marginTop: 16, paddingTop: 13, flexDirection: 'row', alignItems: 'center', gap: 7 },
  lock: { color: '#718078', fontSize: 14 },
  privacyText: { flex: 1, color: '#718078', fontSize: 11, lineHeight: 16 },
  errorCard: { marginTop: 18, borderRadius: 16, padding: 15, backgroundColor: '#FFF2EF', flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  errorIcon: { width: 21, height: 21, textAlign: 'center', overflow: 'hidden', borderRadius: 11, backgroundColor: '#F8DED7', color: '#B54735', fontWeight: '800' },
  errorText: { flex: 1, color: '#783B30', fontSize: 12, lineHeight: 18 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(24,39,28,0.42)', justifyContent: 'center', padding: 20 },
  modalCard: { borderRadius: 24, padding: 22, backgroundColor: '#FFFFFF' },
  modalHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 22 },
  modalEyebrow: { color: '#66806B', fontWeight: '800', fontSize: 10, letterSpacing: 1.3 },
  modalTitle: { color: '#1D3326', fontSize: 23, fontWeight: '800', marginTop: 4 },
  closeButton: { fontSize: 27, lineHeight: 30, color: '#78847B', width: 36, textAlign: 'center' },
  fieldLabel: { fontSize: 10, letterSpacing: 1, fontWeight: '800', color: '#617267', marginBottom: 7 },
  endpointLabel: { marginTop: 16 },
  input: { minHeight: 49, borderRadius: 13, borderWidth: 1, borderColor: '#DCE4DB', paddingHorizontal: 13, color: '#263A2D', fontSize: 14 },
  fieldHint: { marginTop: 11, fontSize: 12, lineHeight: 18, color: '#76827A' },
  saveButton: { marginTop: 21, height: 51, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: GREEN },
  saveText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});

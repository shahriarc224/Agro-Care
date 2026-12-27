import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { processLeafImage } from './src/images/removeBackground';
import { pickAndProcessPhoto } from './src/images/pickPhoto';
import React, { useEffect, useRef, useState } from 'react';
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
import {
  API_BASE_URL,
  checkServer,
  predictLeaf,
  setApiBaseUrl,
  type PredictionResponse,
} from './src/api/client';

type LeafImage = { uri: string };
type Prediction = PredictionResponse;

const GREEN = '#276749';

export default function App() {
  const [serverUrl, setServerUrl] = useState(API_BASE_URL);
  const [draftUrl, setDraftUrl] = useState(API_BASE_URL);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [image, setImage] = useState<LeafImage | null>(null);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [checkingPhoto, setCheckingPhoto] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverConnected, setServerConnected] = useState<boolean | null>(null);
  const [checkingServer, setCheckingServer] = useState(false);
  const requestId = useRef(0);
  const busy = useRef(false);
  const [originalUri, setOriginalUri] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem('server_url').then((savedUrl) => {
      const initialUrl = savedUrl || API_BASE_URL;
      setApiBaseUrl(initialUrl);
      if (active) {
        setServerUrl(initialUrl);
        void refreshServerStatus();
      }
    }).catch(() => {
      if (active) void refreshServerStatus();
    });
    return () => { active = false; };
  }, []);

  const refreshServerStatus = async () => {
    setCheckingServer(true);
    const connected = await checkServer();
    setServerConnected(connected);
    setCheckingServer(false);
  };

  const openSettings = () => {
    setDraftUrl(serverUrl);
    setSettingsOpen(true);
  };

  const saveSettings = async () => {
    const nextUrl = draftUrl.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(nextUrl)) {
      Alert.alert('Check the address', 'Include http:// or https:// in the server address.');
      return;
    }
    await AsyncStorage.setItem('server_url', nextUrl);
    setApiBaseUrl(nextUrl);
    setServerUrl(nextUrl);
    setSettingsOpen(false);
    void refreshServerStatus();
  };

  // Both pickers go through the same local processing path. No original
  // photo is sent to the server, including for validation.
  const processPhoto = async (uri: string) => {
    setCheckingPhoto(true);
    setImage(null);
    setPrediction(null);
    setError(null);
    setPhotoError(null);
    try {
      const processedUri = await processLeafImage(uri);
      setImage({ uri: processedUri });
    } catch (cause) {
      setPhotoError(cause instanceof Error ? cause.message : 'Background removal failed. Please retry.');
    } finally {
      setCheckingPhoto(false);
    }
  };

  const chooseImage = async (source: 'camera' | 'library') => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Camera access needed', 'Allow camera access to take a leaf photo.');
          return;
        }
      }
      await pickAndProcessPhoto(source, {
        camera: () => ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 }),
        library: () => ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 }),
      }, async (uri) => {
        setOriginalUri(uri);
        await processPhoto(uri);
      });
    } catch {
      Alert.alert('Could not open photos', 'Check camera or photo access in your device settings and try again.');
    } finally {
      busy.current = false;
    }
  };

  const retryProcessing = async () => {
    if (!originalUri || busy.current) return;
    busy.current = true;
    try {
      await processPhoto(originalUri);
    } finally {
      busy.current = false;
    }
  };

  const analyzeLeaf = async () => {
    if (!image || busy.current) return;
    busy.current = true;
    const activeRequest = ++requestId.current;
    setLoading(true);
    setError(null);
    setPrediction(null);
    try {
      const result = await predictLeaf(image.uri);
      if (activeRequest === requestId.current) setPrediction(result);
    } catch (cause) {
      if (activeRequest === requestId.current) {
        setError(cause instanceof Error ? cause.message : 'Could not analyze this photo. Please try again.');
      }
    } finally {
      busy.current = false;
      if (activeRequest === requestId.current) setLoading(false);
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
            <ImageBackground source={{ uri: image.uri }} style={styles.imagePreview} imageStyle={styles.previewImage} resizeMode="contain">
              <View style={styles.photoTag}><Text style={styles.photoTagText}>PROCESSED PREVIEW</Text></View>
            </ImageBackground>
          ) : (
            <View style={styles.imageEmpty}>
              <View style={styles.illustrationCircle}><Text style={styles.illustrationLeaf}>❧</Text></View>
              <Text style={styles.emptyTitle}>{checkingPhoto ? 'Removing background…' : 'Add a clear photo of one leaf'}</Text>
              <Text style={styles.emptySubtitle}>Keep the leaf centered and in focus</Text>
            </View>
          )}
          <View style={styles.imageActions}>
            <Pressable style={styles.outlineButton} onPress={() => chooseImage('camera')} disabled={checkingPhoto || loading} accessibilityRole="button">
              <Text style={styles.buttonGlyph}>◉</Text><Text style={styles.outlineText}>Take photo</Text>
            </Pressable>
            <Pressable style={styles.outlineButton} onPress={() => chooseImage('library')} disabled={checkingPhoto || loading} accessibilityRole="button">
              <Text style={styles.buttonGlyph}>▧</Text><Text style={styles.outlineText}>Upload</Text>
            </Pressable>
            <Pressable
              style={[styles.outlineButton, styles.rejectButton, !image && !photoError && styles.rejectButtonDisabled]}
              onPress={() => {
                requestId.current += 1;
                setLoading(false);
                setImage(null);
                setOriginalUri(null);
                setPrediction(null);
                setError(null);
                setPhotoError(null);
                setCheckingPhoto(false);
              }}
              disabled={loading || checkingPhoto || (!image && !photoError)}
              accessibilityRole="button"
              accessibilityLabel="Reject photo"
            >
              <Text style={[styles.rejectGlyph, !image && styles.rejectDisabledText]}>×</Text>
              <Text style={[styles.rejectText, !image && styles.rejectDisabledText]}>Reject photo</Text>
            </Pressable>
          </View>
        </View>

        {checkingPhoto ? (
          <View style={styles.processingRow}>
            <ActivityIndicator color={GREEN} />
            <Text style={styles.emptySubtitle}>Removing background on device…</Text>
          </View>
        ) : null}
        {photoError ? (
          <View style={styles.photoErrorCard} accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Text style={styles.photoErrorText}>{photoError}</Text>
            <Pressable onPress={() => void retryProcessing()} accessibilityRole="button">
              <Text style={styles.connectionRetry}>Retry background removal</Text>
            </Pressable>
          </View>
        ) : null}

        <Pressable
          style={[styles.analyzeButton, (!image || loading) && styles.buttonDisabled]}
          onPress={analyzeLeaf}
          disabled={!image || loading}
          accessibilityRole="button"
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.sparkle}>✦</Text>}
          <Text style={styles.analyzeText}>{loading ? 'Uploading and analyzing…' : 'Confirm & analyze'}</Text>
        </Pressable>

        {error ? <View style={styles.errorCard}><Text style={styles.errorIcon}>!</Text><Text style={styles.errorText}>{error}</Text></View> : null}
        {prediction ? <PredictionCard prediction={prediction} serverUrl={serverUrl} /> : null}

        <View style={styles.connection}>
          <Text style={styles.connectionIcon}>⌁</Text>
          <Text style={styles.connectionLabel}>
            {checkingServer ? 'Checking…' : serverConnected === true ? 'Server connected' : serverConnected === false ? 'Not connected' : 'Server'}
          </Text>
          <Text style={styles.connectionUrl} numberOfLines={1}>{serverUrl}</Text>
          <Pressable onPress={() => void refreshServerStatus()} disabled={checkingServer} accessibilityRole="button" accessibilityLabel="Retry server connection">
            <Text style={styles.connectionRetry}>{checkingServer ? '…' : 'Retry'}</Text>
          </Pressable>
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
            <TextInput value="/predict" editable={false} style={styles.input} />
            <Text style={styles.fieldHint}>Use the Phone URL printed by the server. Phone and laptop must share Wi-Fi.</Text>
            <Pressable style={styles.saveButton} onPress={saveSettings}><Text style={styles.saveText}>Save connection</Text></Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function PredictionCard({ prediction, serverUrl }: { prediction: Prediction; serverUrl: string }) {
  const confidence = Math.max(0, Math.min(1, prediction.confidence));
  const heatmapUri = prediction.heatmap;
  return (
    <View style={styles.resultCard}>
      <View style={styles.sectionLabel}><Text style={styles.sectionIcon}>⌖</Text><Text style={styles.sectionText}>PREDICTION</Text></View>
      <Text style={styles.disease}>{prediction.display_name}</Text>
      <View style={styles.confidenceRow}><Text style={styles.confidenceLabel}>Model confidence</Text><Text style={styles.confidenceValue}>{Math.round(confidence * 100)}%</Text></View>
      <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${confidence * 100}%` }]} /></View>
      {prediction.low_confidence ? <Text style={styles.lowConfidence}>Low confidence - try a clearer, closer photo of a single leaf.</Text> : null}
      <View style={styles.divider} />
      <View style={styles.sectionLabel}><Text style={styles.sectionIcon}>◎</Text><Text style={styles.sectionText}>WHY THIS RESULT</Text></View>
      <Text style={styles.explanation}>{prediction.explanation}</Text>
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
  imagePreview: { height: 228, backgroundColor: '#E3E9E1', justifyContent: 'flex-start', alignItems: 'flex-end' },
  previewImage: { resizeMode: 'contain' },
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
  connectionRetry: { color: GREEN, fontSize: 11, fontWeight: '800', paddingLeft: 6 },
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
  lowConfidence: { marginTop: 10, color: '#8A5631', fontSize: 12, lineHeight: 18 },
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
  processingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  photoErrorCard: { marginTop: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: '#FFF0EE' },
  photoErrorText: { color: '#B42318', fontSize: 14, fontWeight: '700' },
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

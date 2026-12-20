// components/ImagePreview.js
// Prévisualisation AVANT / APRÈS de la PHOTO re-teintée selon un mapping de couleurs.
//
// Deux implémentations :
// - Web    : rendu sur un <canvas> (getImageData / putImageData).
// - Natif  : chaîne PNG en data URI (voir lib/nativePreview.js), affichée
//            par un <Image>. Les deux rendus sont visuellement équivalents :
//            même algorithme de re-teinte (lib/imageRecolor.js), même échelle.
//
// Dans les deux cas, le traitement est 100 % local : aucun pixel n'est envoyé.

import React, { useMemo, useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Platform, Image } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../lib/theme';
import { useLang } from '../lib/i18n';
import { recolorRGBA, gradeRGBA } from '../lib/imageRecolor';
import { renderNativePreview } from '../lib/nativePreview';

const MAX_PREVIEW = 480;

export default function ImagePreview({ imageUri, mappings = [], grade = null, title }) {
  const { theme } = useTheme();
  const { t } = useLang();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const displayTitle = title || t('previewImage');
  const [view, setView] = useState('after');
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const canvasRef = useRef(null);
  const [beforeData, setBeforeData] = useState(null);
  const [afterData, setAfterData] = useState(null);
  const dimsRef = useRef({ w: 0, h: 0 });

  // Data URI (natif) — l'une des deux selon l'onglet actif.
  const [nativeUris, setNativeUris] = useState(null);

  const isWeb = Platform.OS === 'web';

  // Identifiant du rendu : change dès que l'ambiance ou l'harmonie change.
  const sig = useMemo(() => {
    if (grade) return `grade:${grade.key || grade.id || 'custom'}`;
    return (mappings || []).map((m) => `${m.hexOrigine || ''}>${m.hexCible || ''}`).join('|');
  }, [mappings, grade]);

  const gradeFn = grade ? grade.transform : null;

  // --- Web : canvas -----------------------------------------------------
  useEffect(() => {
    if (!isWeb || !imageUri) return;
    if (!gradeFn && !mappings.length) return;
    let cancelled = false;
    setReady(false);
    setFailed(false);

    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        let { width, height } = img;
        const scale = Math.min(1, MAX_PREVIEW / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
        dimsRef.current = { w: width, h: height };

        const off = document.createElement('canvas');
        off.width = width;
        off.height = height;
        const octx = off.getContext('2d');
        octx.drawImage(img, 0, 0, width, height);
        const original = octx.getImageData(0, 0, width, height);
        const recolored = gradeFn
          ? gradeRGBA(original.data, gradeFn)
          : recolorRGBA(original.data, mappings);
        setBeforeData(original);
        setAfterData(new ImageData(recolored, width, height));
        setReady(true);
      } catch (e) {
        console.warn('ImagePreview:', e);
        setFailed(true);
      }
    };
    img.onerror = () => { if (!cancelled) setFailed(true); };
    img.src = imageUri;
    return () => { cancelled = true; };
  }, [isWeb, imageUri, sig]);

  useEffect(() => {
    if (!isWeb || !ready) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h } = dimsRef.current;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const data = view === 'before' ? beforeData : afterData;
    if (data) ctx.putImageData(data, 0, 0);
  }, [isWeb, ready, view, sig, beforeData, afterData]);

  // --- Natif : data URI PNG --------------------------------------------
  useEffect(() => {
    if (isWeb || !imageUri) return;
    if (!gradeFn && !mappings.length) return;
    let cancelled = false;
    setReady(false);
    setFailed(false);
    setNativeUris(null);

    renderNativePreview(imageUri, { mappings, grade })
      .then((res) => {
        if (cancelled) return;
        setNativeUris(res);
        setReady(true);
      })
      .catch((e) => {
        console.warn('ImagePreview (natif):', e);
        if (!cancelled) setFailed(true);
      });

    return () => { cancelled = true; };
  }, [isWeb, imageUri, sig]);

  if (!imageUri) return null;
  if (!grade && !mappings.length) return null;

  const nativeSrc = nativeUris
    ? (view === 'before' ? nativeUris.beforeUri : nativeUris.afterUri)
    : null;

  return (
    <View style={styles.wrap}>
      <View style={styles.titleRow}>
        <Feather name="image" size={15} color={theme.textSecondary} />
        <Text style={styles.title}>{displayTitle}</Text>
      </View>

      <View style={styles.toggleRow}>
        <Pressable
          onPress={() => setView('before')}
          style={({ pressed }) => [
            styles.toggleBtn,
            view === 'before' && styles.toggleBtnActive,
            pressed && styles.toggleBtnPressed,
          ]}
        >
          <Text style={[styles.toggleTxt, view === 'before' && styles.toggleTxtActive]}>{t('previewBefore')}</Text>
        </Pressable>
        <Pressable
          onPress={() => setView('after')}
          style={({ pressed }) => [
            styles.toggleBtn,
            view === 'after' && styles.toggleBtnActive,
            pressed && styles.toggleBtnPressed,
          ]}
        >
          <Text style={[styles.toggleTxt, view === 'after' && styles.toggleTxtActive]}>{t('previewAfter')}</Text>
        </Pressable>
      </View>

      <View style={styles.frame}>
        {failed ? (
          <Text style={styles.errTxt}>{t('previewError')}</Text>
        ) : !ready ? (
          <Text style={styles.loadingTxt}>{t('previewGenerate')}</Text>
        ) : isWeb ? (
          <canvas
            ref={canvasRef}
            style={{
              maxWidth: '100%',
              maxHeight: 240,
              width: 'auto',
              height: 'auto',
              borderRadius: 10,
              display: 'block',
              margin: '0 auto',
              objectFit: 'contain',
            }}
          />
        ) : (
          <Image
            source={{ uri: nativeSrc }}
            style={styles.nativeImg}
            resizeMode="contain"
            accessibilityLabel={view === 'before' ? t('previewBefore') : t('previewAfter')}
          />
        )}
      </View>
      <Text style={styles.caption}>
        {view === 'before' ? t('previewCapBefore') : t('previewCapAfter')}
      </Text>
    </View>
  );
}

function makeStyles(t) {
  return StyleSheet.create({
    wrap: { width: '100%', marginTop: 18 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 },
    title: { fontSize: 13, fontWeight: '800', color: t.textPrimary },
    toggleRow: {
      flexDirection: 'row',
      alignSelf: 'flex-start',
      backgroundColor: t.surfaceMuted,
      borderRadius: 10,
      padding: 4,
      gap: 4,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: t.border,
    },
    toggleBtn: { paddingHorizontal: 18, paddingVertical: 7, borderRadius: 7 },
    toggleBtnActive: { backgroundColor: t.accent },
    toggleBtnPressed: {
      ...(Platform.OS === 'web'
        ? { transform: [{ scale: 0.96 }] }
        : { opacity: 0.7 }),
    },
    toggleTxt: { fontSize: 12.5, fontWeight: '700', color: t.textSecondary },
    toggleTxtActive: { color: t.accentOnText },
    frame: {
      width: '100%',
      minHeight: 120,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 8,
      overflow: 'hidden',
    },
    nativeImg: {
      width: '100%',
      height: 240,
      borderRadius: 10,
    },
    loadingTxt: { color: t.textSecondary, fontSize: 12, paddingVertical: 30 },
    errTxt: { color: t.danger, fontSize: 12, paddingVertical: 30 },
    caption: { marginTop: 10, fontSize: 11, color: t.textMuted, lineHeight: 16 },
  });
}

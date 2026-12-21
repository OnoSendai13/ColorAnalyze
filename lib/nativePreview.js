// lib/nativePreview.js
// Prévisualisation AVANT / APRÈS sur plateformes natives (Android / iOS).
//
// Le web utilise un <canvas> (voir components/ImagePreview.js). Sur natif il
// n'y a pas de canvas : on passe donc par une chaîne PNG.
//
//  1. expo-image-manipulator redimensionne l'image (rapide, natif)
//  2. upng-js décode le PNG en RGBA (100 % JS, pas de dépendance DOM)
//  3. lib/imageRecolor.js applique le grading d'ambiance ou la recoloration
//     de palette (100 % JS pur, déjà utilisé pour l'analyse)
//  4. upng-js ré-encode le RGBA en PNG -> data URI base64
//
// Le data URI est affiché par un <Image> React Native (Fresco côté Android
// gère nativement les URI "data:image/png;base64,...").
//
// Tout est local : aucun pixel ne quitte l'appareil.

import { Image } from 'react-native';
import * as ImageManipulator from 'expo-image-manipulator';
import { gradeRGBA, recolorRGBA } from './imageRecolor';

// Dimension max du côté le plus long. 360 px suffit pour un aperçu lisible
// sur téléphone tout en gardant le traitement par pixel rapide (le coût est
// proportionnel au nombre de pixels).
const MAX_PREVIEW = 360;

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Décode une chaîne base64 en Uint8Array (sans btoa/atob, indisponible partout). */
export function base64ToBytes(base64) {
  const lookup = new Uint8Array(256);
  for (let i = 0; i < BASE64_CHARS.length; i++) lookup[BASE64_CHARS.charCodeAt(i)] = i;

  const len = base64.length;
  let bufferLength = len * 0.75;
  if (base64[len - 1] === '=') {
    bufferLength--;
    if (base64[len - 2] === '=') bufferLength--;
  }
  const bytes = new Uint8Array(bufferLength);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const e1 = lookup[base64.charCodeAt(i)];
    const e2 = lookup[base64.charCodeAt(i + 1)];
    const e3 = lookup[base64.charCodeAt(i + 2)];
    const e4 = lookup[base64.charCodeAt(i + 3)];
    bytes[p++] = (e1 << 2) | (e2 >> 4);
    if (base64.charCodeAt(i + 2) !== 61) bytes[p++] = ((e2 & 15) << 4) | (e3 >> 2);
    if (base64.charCodeAt(i + 3) !== 61) bytes[p++] = ((e3 & 3) << 6) | (e4 & 63);
  }
  return bytes;
}

/** Encode un Uint8Array en base64 (implémentation pure JS). */
export function bytesToBase64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += BASE64_CHARS[b0 >> 2];
    out += BASE64_CHARS[((b0 & 3) << 4) | ((b1 || 0) >> 4)];
    out += b1 === undefined ? '=' : BASE64_CHARS[((b1 & 15) << 2) | ((b2 || 0) >> 6)];
    out += b2 === undefined ? '=' : BASE64_CHARS[b2 & 63];
  }
  return out;
}

/** Dimensions d'une image locale (file:// ou content://). */
function getImageSize(uri) {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (e) => reject(e || new Error("Dimensions de l'image illisibles."))
    );
  });
}

/**
 * Produit une version redimensionnee de l'image, pour l'affichage principal.
 *
 * Pourquoi : le composant <Image> de React Native decode le fichier SOURCE
 * a sa pleine resolution, meme s'il n'affiche que 220 px de haut. Sur une
 * photo de smartphone (4776 x 7164), cela represente ~34 Mo decompresses en
 * memoire — c'est le principal poste de l'avertissement Play « utilisation
 * de memoire ».
 *
 * On renvoie donc un data URI JPEG de 720 px de large (suffisant pour un
 * affichage de 220 px sur un ecran 3x) au lieu du fichier original.
 *
 * @param {string} uri
 * @returns {Promise<string|null>} data URI, ou null si l'operation echoue
 */
export async function makeDisplayUri(uri) {
  if (!uri) return null;
  try {
    const src = await getImageSize(uri);
    const scale = Math.min(1, 720 / Math.max(src.width, src.height));
    const w = Math.max(1, Math.round(src.width * scale));
    const h = Math.max(1, Math.round(src.height * scale));
    const manipulated = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: w, height: h } }],
      { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG, base64: true }
    );
    return `data:image/jpeg;base64,${manipulated.base64}`;
  } catch (e) {
    // En cas d'echec, l'original reste affiche : ce n'est qu'une optimisation.
    console.warn('makeDisplayUri:', e);
    return null;
  }
}

/**
 * Produit les deux images de prévisualisation (avant / après).
 * @param {string} imageUri - URI locale de l'image choisie
 * @param {object} opts
 * @param {Array}  opts.mappings - recoloration de palette (harmonies)
 * @param {object} opts.grade - { transform } pour le grading d'ambiance
 * @returns {Promise<{beforeUri:string, afterUri:string, width:number, height:number}>}
 */
export async function renderNativePreview(imageUri, { mappings = [], grade = null } = {}) {
  if (!imageUri) throw new Error("Aucune image.");

  // 1. Dimensions d'origine -> taille cible conservant le ratio.
  const src = await getImageSize(imageUri);
  const scale = Math.min(1, MAX_PREVIEW / Math.max(src.width, src.height));
  const targetW = Math.max(1, Math.round(src.width * scale));
  const targetH = Math.max(1, Math.round(src.height * scale));

  // 2. Redimensionnement natif -> PNG base64.
  const manipulated = await ImageManipulator.manipulateAsync(
    imageUri,
    [{ resize: { width: targetW, height: targetH } }],
    { compress: 1, format: ImageManipulator.SaveFormat.PNG, base64: true }
  );
  const beforeUri = `data:image/png;base64,${manipulated.base64}`;

  // 3. Décodage PNG -> RGBA.
  const UPNG = require('upng-js');
  const png = UPNG.decode(base64ToBytes(manipulated.base64).buffer);
  const rgba = new Uint8ClampedArray(UPNG.toRGBA8(png)[0]);
  const width = png.width;
  const height = png.height;

  // 4. Transformation colorimétrique.
  const out = grade && typeof grade.transform === 'function'
    ? gradeRGBA(rgba, grade.transform)
    : recolorRGBA(rgba, mappings);

  // 5. Ré-encodage PNG -> data URI.
  //
  // IMPORTANT : le 4e argument de UPNG.encode est le nombre de couleurs de
  // palette (0 = auto). En mode auto, upng-js tente une palette PNG quand
  // l'image a <= 256 couleurs, et cette branche produit un PNG invalide sur
  // les petites images (erreur au decodage : "Cannot read properties of
  // undefined"). Le 6e argument `forbidPlte` force le truecolor RGBA :
  // resultat lossless sur toutes les tailles, y compris 2x1.
  const encoded = UPNG.encode([out.buffer], width, height, 0, undefined, true);
  const afterUri = `data:image/png;base64,${bytesToBase64(new Uint8Array(encoded))}`;

  return { beforeUri, afterUri, width, height };
}

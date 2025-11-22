# Gyro Breathing Grid

Une grille animée dont l'origine d'une onde de "respiration" se déplace selon l'inclinaison du smartphone (gyroscope / orientation). Sur desktop, la position horizontale de la souris sert de fallback.

## Fonctionnement

- Cycle de respiration sinus : montée → descente (période configurable).
- L'origine de l'onde est mappée sur `gamma` (DeviceOrientation) normalisée dans [-1,1].
- Les cellules gonflent (scale) et génèrent une ombre selon une amplitude dépendante de la distance à l'origine et de l'inclinaison actuelle.
- Lissage de l'inclinaison pour éviter des saccades.
- Pause automatique quand l'onglet est caché.

## Fichiers

- `index.html` : Structure principale, inclut le bouton d'activation et la grille vide.
- `src/styles.css` : Styles (variables CSS, responsive, respect de reduced motion).
- `src/main.js` : Génération dynamique de la grille + animation + gestion orientation.
- `README.md` : Ce fichier.

## Démarrage

Ouvrir simplement `index.html` dans un navigateur moderne.

### iOS / Safari : conditions nécessaires

1. Contexte sécurisé : charger via `https://` ou `http://localhost` (IP locale récente possible). Pas de gyroscope si page servie en `file://` ou HTTP distant non chiffré.
2. Action utilisateur : le clic sur le bouton déclenche `requestPermission()`.
3. Réglage Safari (sur certains iOS) : Réglages > Safari > Confidentialité et sécurité > "Mouvement & orientation" doit être activé.

Le script essaie de demander les deux permissions (Orientation + Motion) si disponibles et affiche des messages de diagnostic en cas de refus ou d'absence de données.

## Personnalisation rapide

Modifier dans `src/main.js` :

```js
const CONFIG = {
  cols: 10,
  rows: 10,
  period: 4000,
  waveTravelTime: 1200,
  orientationSmoothing: 0.08,
  autoStart: false,
  showIndex: false,
};
```

## Idées d'améliorations

- Palette adaptative selon l'angle (dégradé de couleurs).
- Support tactile pour "drag" l'origine sur desktop.
- Ajout d'un mode pause manuel.
- Export en composant Web (Custom Element).
- Mode audio (son de respiration synchronisé).
- Utiliser `rotationRate` (DeviceMotion) pour moduler l'intensité quand l'appareil tourne.

## Compatibilité

- Mobile: Chrome/Android OK (souvent sans demande explicite). Safari iOS: nécessite contexte sécurisé + clic + parfois réglage.
- Desktop: Fallback souris si `DeviceOrientationEvent` non supporté.
- Si `DeviceMotionEvent` disponible, on enregistre aussi un listener pour enrichir ou vérifier la réception des capteurs.

## Licence

MIT (ajoutez un fichier LICENSE si nécessaire).

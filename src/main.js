/**
 * Gyro Breathing Grid
 * -------------------
 * Génère dynamiquement une grille et anime une "onde de respiration" dont l'origine
 * se déplace selon l'inclinaison du smartphone (DeviceOrientation). Sur desktop, la
 * position horizontale de la souris sert de fallback. Inclut un lissage pour éviter
 * les saccades.
 */

const CONFIG = {
  cols: 10,
  rows: 10,
  period: 4000, // durée d'un cycle respiration (ms)
  waveTravelTime: 1200, // temps pour traverser la grille (ms)
  orientationSmoothing: 0.08, // facteur de lissage (0..1)
  autoStart: false, // activer direct orientation si possible
  showIndex: false, // afficher indices dans les cellules (debug)
  maxLift: 160, // hauteur max translateZ (px) pour l'effet de soulèvement
  pause: 800, // délai (ms) de repos entre deux respirations (après expiration)
};

// State
let tiltX = 0; // -1 (gauche) -> +1 (droite) lissé
let targetTiltX = 0; // valeur brute avant lissage
let tiltY = 0; // -1 (haut) -> +1 (bas) lissé
let targetTiltY = 0; // valeur brute avant lissage
let running = true; // animation active
let orientationDataReceived = false; // flag: avons-nous reçu des données ?
let motionDataReceived = false; // avons-nous reçu des données DeviceMotion ?
const isiOS = /iP(ad|hone|od)/.test(navigator.userAgent);

// DOM refs
const gridEl = document.getElementById("grid");
const debugEl = document.getElementById("debug");
const gyroBtn = document.getElementById("gyro-btn");

// Appliquer dimensions au CSS (pour pouvoir changer dynamiquement si besoin)
function applyGridSize(cols, rows) {
  gridEl.style.setProperty("--cols", cols);
  gridEl.style.setProperty("--rows", rows);
}
applyGridSize(CONFIG.cols, CONFIG.rows);

// Génération des cellules + pré-calcul de xNorm
const cells = [];
function createCells() {
  const frag = document.createDocumentFragment();
  for (let r = 0; r < CONFIG.rows; r++) {
    for (let c = 0; c < CONFIG.cols; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.col = c;
      cell.dataset.row = r;
      // position normalisée -1 -> +1
      const xNorm = (c / (CONFIG.cols - 1)) * 2 - 1;
      const yNorm = (r / (CONFIG.rows - 1)) * 2 - 1; // vertical normalisé
      if (CONFIG.showIndex) {
        cell.textContent = `${c},${r}`;
      }
      cells.push({ el: cell, col: c, row: r, xNorm, yNorm });
      frag.appendChild(cell);
    }
  }
  gridEl.appendChild(frag);
}
createCells();

// Permission + orientation handling
function handleOrientation(evt) {
  // gamma = gauche/droite ; beta = avant/arrière
  if (evt.gamma != null) {
    orientationDataReceived = true;
    const normX = evt.gamma / 45;
    targetTiltX = Math.max(-1, Math.min(1, normX));
  }
  if (evt.beta != null) {
    const normY = evt.beta / 45; // penché en avant -> +
    targetTiltY = Math.max(-1, Math.min(1, normY));
  }
}

function handleMotion(evt) {
  // Marque qu'on reçoit bien des données de mouvement (rotationRate, acceleration...)
  motionDataReceived = true;
}

function requestSensorsPermission() {
  const orientationSupported = typeof DeviceOrientationEvent !== "undefined";
  const motionSupported = typeof DeviceMotionEvent !== "undefined";

  if (!orientationSupported && !motionSupported) {
    gyroBtn.textContent = "Capteurs non supportés";
    debugEl.textContent = "DeviceOrientation & DeviceMotion indisponibles.";
    gyroBtn.disabled = true;
    return;
  }

  const orientationNeeds =
    orientationSupported &&
    typeof DeviceOrientationEvent.requestPermission === "function";
  const motionNeeds =
    motionSupported &&
    typeof DeviceMotionEvent.requestPermission === "function";

  if (!window.isSecureContext) {
    debugEl.textContent =
      "⚠️ Contexte non sécurisé (HTTPS ou localhost requis sur iOS).";
  }

  const orientationPromise = orientationNeeds
    ? DeviceOrientationEvent.requestPermission().catch((err) => ({
        error: err,
      }))
    : Promise.resolve("auto");
  const motionPromise = motionNeeds
    ? DeviceMotionEvent.requestPermission().catch((err) => ({ error: err }))
    : Promise.resolve("auto");

  Promise.all([orientationPromise, motionPromise])
    .then(([oState, mState]) => {
      const oError = typeof oState === "object" && oState?.error;
      const mError = typeof mState === "object" && mState?.error;
      const oVal = oError ? "error" : oState;
      const mVal = mError ? "error" : mState;
      console.log("[SensorPermission] orientation:", oState, "motion:", mState);
      const orientationGranted = oVal === "granted" || oVal === "auto";
      const motionGranted = mVal === "granted" || mVal === "auto";

      if (orientationGranted) startOrientation();
      if (motionGranted) startMotion();

      if (orientationGranted || motionGranted) {
        gyroBtn.textContent = "Capteurs activés ✅";
        gyroBtn.disabled = true;
        runOrientationReceptionTest();
        runMotionReceptionTest();
      } else {
        gyroBtn.textContent = "Permission refusée ❌";
        showDeniedHelp(`${oVal}|${mVal}`);
        if (oError || mError) {
          debugEl.textContent = `Erreur capteurs: ${
            (oError || mError).message || "inconnue"
          }`;
        }
      }
    })
    .catch((err) => {
      console.error("Erreur permission capteurs:", err);
      gyroBtn.textContent = "Erreur capteurs ❌";
      debugEl.textContent = "Erreur permission: " + err.message;
    });
}

function startOrientation() {
  window.addEventListener("deviceorientation", handleOrientation, {
    passive: true,
  });
}

function startMotion() {
  window.addEventListener("devicemotion", handleMotion, { passive: true });
}

function runOrientationReceptionTest() {
  setTimeout(() => {
    if (!orientationDataReceived) {
      debugEl.textContent = "Aucune donnée orientation reçue (gamma null).";
      showNoDataHelp("orientation");
    }
  }, 1500);
}

function runMotionReceptionTest() {
  setTimeout(() => {
    if (!motionDataReceived) {
      debugEl.textContent += " | Pas de DeviceMotion.";
    }
  }, 1500);
}

function showDeniedHelp(state) {
  let msg = "Permission refusée.";
  if (isiOS) {
    msg +=
      " Sur iOS : Réglages > Safari > Motion & Orientation Access (activer). Puis relance Safari.";
  }
  msg +=
    " Vous pouvez aussi vider les données du site si vous avez précédemment refusé.";
  if (!window.isSecureContext) {
    msg += " Contexte non sécurisé détecté: utilisez HTTPS ou localhost.";
  }
  debugEl.textContent = msg + ` (state="${state}")`;
}

function showNoDataHelp(kind) {
  let msg =
    kind === "orientation"
      ? "Pas de valeurs de gyroscope."
      : "Pas de DeviceMotion.";
  if (isiOS) {
    msg += " Vérifiez Réglages > Safari > Mouvement & orientation.";
  }
  msg += " Charger via HTTPS ou localhost.";
  debugEl.textContent += " " + msg;
}

gyroBtn.addEventListener("click", requestSensorsPermission);
if (CONFIG.autoStart) {
  requestSensorsPermission();
}

// Fallback: souris sur desktop -> map position X en tilt
if (!("DeviceOrientationEvent" in window)) {
  window.addEventListener("mousemove", (e) => {
    const xRatio = e.clientX / window.innerWidth; // 0..1
    targetTiltX = xRatio * 2 - 1; // -1..1
    const yRatio = e.clientY / window.innerHeight; // 0..1
    targetTiltY = yRatio * 2 - 1; // -1..1 (haut -> -1, bas -> +1)
  });
}

// Outil de respiration (inspiration + expiration)
// Fonction de respiration avec pause :
// Cycle : inspiration + expiration (CONFIG.period) puis repos (CONFIG.pause)
// totalCycle = period + pause. Durant la pause on renvoie 0.
function breathWave(activeTime) {
  // activeTime: temps écoulé dans le segment actif (0..CONFIG.period)
  const phase = activeTime / CONFIG.period; // 0..1
  return Math.max(0, Math.sin(Math.PI * phase)); // 0 → 1 → 0
}

// Animation principale
function animate(now) {
  if (!running) return; // si suspendu (tab caché)

  // Lissage tiltX -> approche exponentielle
  tiltX += (targetTiltX - tiltX) * CONFIG.orientationSmoothing;
  tiltY += (targetTiltY - tiltY) * CONFIG.orientationSmoothing;

  // Durée totale incluant la pause
  const totalCycle = CONFIG.period + CONFIG.pause;

  cells.forEach((cellObj) => {
    const { el, xNorm, yNorm } = cellObj;
    const originX = tiltX;
    const originY = tiltY;
    const dx = xNorm - originX;
    const dy = yNorm - originY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxDist = Math.sqrt(2 * 2 + 2 * 2); // diagonale du carré normé

    // décalage temporel selon la distance
    const delay = (dist / maxDist) * CONFIG.waveTravelTime;
    // Temps local avec pause (on applique décalage puis modulo sur totalCycle)
    const localTimeWithPause = (now - delay + totalCycle) % totalCycle; // 0..totalCycle
    const inActiveSegment = localTimeWithPause <= CONFIG.period; // respiration ou pause ?
    const activeTime = inActiveSegment ? localTimeWithPause : CONFIG.period; // clamp
    const breath = inActiveSegment ? breathWave(activeTime) : 0; // pendant pause -> 0

    const tiltStrength = Math.min(1, Math.sqrt(tiltX * tiltX + tiltY * tiltY));
    const proximityFactor = 1 - dist / maxDist;
    const amplitude = 0.18 + 0.82 * tiltStrength * Math.max(0, proximityFactor);

    // Hauteur de soulèvement (translateZ) plutôt que simple scale
    const lift = breath * amplitude * CONFIG.maxLift; // px
    // Légère amplification perceptive via scale (optionnel, très subtil)
    const perceptiveScale = 1 + (lift / CONFIG.maxLift) * 0.07;
    // Multi-layer shadow réaliste en fonction de la hauteur
    const s1y = Math.round(lift * 0.08);
    const s1b = Math.round(lift * 0.18);
    const s2y = Math.round(lift * 0.25);
    const s2b = Math.round(lift * 0.5);
    const alphaBase = 0.22;
    const alphaFar = 0.15;
    const shadowCss =
      lift > 2
        ? `0 ${s1y}px ${s1b}px -${Math.round(
            lift * 0.05
          )}px rgba(0,0,0,${alphaBase}),
           0 ${s2y}px ${s2b}px -${Math.round(
            lift * 0.18
          )}px rgba(0,0,0,${alphaFar})`
        : "none";

    // Appliquer transform 3D; perspective sur parent gère effet de taille
    el.style.transform = `translateZ(${lift}px) scale(${perceptiveScale})`;
    el.style.boxShadow = shadowCss;
    el.style.zIndex = String(Math.round(lift));
    el.dataset.intensity = lift > 4 ? "1" : "0";
  });

  debugEl.textContent = `tiltX: ${tiltX.toFixed(2)} | tiltY: ${tiltY.toFixed(
    2
  )}`;
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

// Pause animation si page non visible (optimisation batterie)
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    running = false;
  } else {
    running = true;
    requestAnimationFrame(animate);
  }
});

// Accessibilité: informer utilisateur si orientation non supportée
if (!("DeviceOrientationEvent" in window)) {
  debugEl.textContent += " (fallback souris)";
}

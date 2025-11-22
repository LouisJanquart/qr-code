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
};

// State
let tiltX = 0; // -1 (gauche) -> +1 (droite) lissé
let targetTiltX = 0; // valeur brute avant lissage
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
      if (CONFIG.showIndex) {
        cell.textContent = `${c},${r}`;
      }
      cells.push({ el: cell, col: c, row: r, xNorm });
      frag.appendChild(cell);
    }
  }
  gridEl.appendChild(frag);
}
createCells();

// Permission + orientation handling
function handleOrientation(evt) {
  if (evt.gamma == null) return;
  orientationDataReceived = true;
  // gamma ~ [-90, 90] -> normaliser dans [-1, 1]
  const normalized = evt.gamma / 45; // plus sensible
  targetTiltX = Math.max(-1, Math.min(1, normalized));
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
  });
}

// Outil de respiration (inspiration + expiration)
function breathWave(phase) {
  // phase entre 0 et 1 -> sin(π * phase) = 0 → 1 → 0
  return Math.max(0, Math.sin(Math.PI * phase));
}

// Animation principale
function animate(now) {
  if (!running) return; // si suspendu (tab caché)

  // Lissage tiltX -> approche exponentielle
  tiltX += (targetTiltX - tiltX) * CONFIG.orientationSmoothing;

  // phase globale sur [0,1]
  const globalPhase = (now % CONFIG.period) / CONFIG.period;

  cells.forEach((cellObj) => {
    const { el, xNorm } = cellObj;
    const origin = tiltX; // déplacement de l'origine selon inclinaison
    const dist = Math.abs(xNorm - origin); // distance dans repère normalisé
    const maxDist = 2; // amplitude totale possible [-1..+1] => range 2

    // décalage temporel selon la distance
    const delay = (dist / maxDist) * CONFIG.waveTravelTime;
    const localTime = (now - delay + CONFIG.period) % CONFIG.period;
    const localPhase = localTime / CONFIG.period;
    const breath = breathWave(localPhase); // 0..1

    const tiltStrength = Math.abs(tiltX);
    const sideFactor = 1 - dist / maxDist; // 1 proche origine -> 0 loin
    const amplitude = 0.2 + 0.8 * tiltStrength * Math.max(0, sideFactor);

    const scale = 1 + breath * amplitude;
    const shadow = breath * amplitude * 1.5;

    el.style.transform = `scale(${scale})`;
    el.style.boxShadow =
      shadow > 0 ? `0 0 ${shadow}rem rgba(0,0,0,0.9)` : "none";
    // debug intensity if needed
    el.dataset.intensity = Math.round(breath * amplitude * 100) > 0 ? "1" : "0";
  });

  debugEl.textContent = `tiltX: ${tiltX.toFixed(2)}`;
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

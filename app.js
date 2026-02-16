const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");

const roundText = document.getElementById("roundText");
const layerText = document.getElementById("layerText");
const answerButtonsContainer = document.getElementById("answerButtons");
const resultEl = document.getElementById("result");
const nextBtn = document.getElementById("nextBtn");
const restartBtn = document.getElementById("restartBtn");
const reportBtn = document.getElementById("reportBtn");
const exportBtn = document.getElementById("exportBtn");
const questionLabel = document.getElementById("questionLabel");
const logBody = document.getElementById("logBody");

const modes = document.querySelectorAll("input[name=mode]");
const precisionInputs = document.querySelectorAll("input[name=precision]");

const layers = [
  { key: "low", name: "Low cloud", color: "rgba(205, 205, 205, 0.92)" },
  { key: "mid", name: "Mid cloud", color: "rgba(235, 235, 235, 0.9)" },
  { key: "high", name: "High cloud", color: "rgba(255, 255, 255, 0.92)" },
];

const state = {
  totalRounds: 10,
  round: 1,
  stepIndex: 0,
  mode: "simple",
  questionMode: "cloud",
  roundData: null,
  roundAnswers: [],
};

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomCloudCount(allowZero = true, allowEight = true) {
  const absoluteChance = 0.04;
  if (allowZero && allowEight) {
    if (Math.random() < absoluteChance) {
      return Math.random() < 0.5 ? 0 : 8;
    }
    return randomInt(1, 7);
  }
  if (!allowZero && allowEight) {
    if (Math.random() < absoluteChance) {
      return 8;
    }
    return randomInt(1, 7);
  }
  if (allowZero && !allowEight) {
    if (Math.random() < absoluteChance) {
      return 0;
    }
    return randomInt(1, 7);
  }
  return randomInt(1, 7);
}

function roundToHalf(value) {
  return Math.round(value * 2) / 2;
}

function adjustCountForBias(count, bias) {
  if (bias === "edge") {
    return Math.max(0, roundToHalf(count - 1.5));
  }
  if (bias === "horizon") {
    return Math.max(0, roundToHalf(count * 0.35));
  }
  return count;
}

function initRoundAnswers() {
  return {
    low: null,
    mid: null,
    high: null,
    lowCorrect: null,
    midCorrect: null,
    highCorrect: null,
  };
}

function formatLogValue(value) {
  return value === null ? "-" : value.toFixed(1);
}

function getLogCellClass(isCorrect) {
  if (isCorrect === null) {
    return "";
  }
  return isCorrect ? "" : "wrong";
}

function updateLog() {
  logBody.textContent = "";
  state.roundAnswers.forEach((answers, index) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${index + 1}</td>
      <td class="${getLogCellClass(answers.lowCorrect)}">${formatLogValue(answers.low)}</td>
      <td class="${getLogCellClass(answers.midCorrect)}">${formatLogValue(answers.mid)}</td>
      <td class="${getLogCellClass(answers.highCorrect)}">${formatLogValue(answers.high)}</td>
    `;
    logBody.appendChild(row);
  });
}

function resetLog() {
  state.roundAnswers = Array.from({ length: state.totalRounds }, () => initRoundAnswers());
  updateLog();
}

function getSelectedPrecision() {
  const selected = Array.from(precisionInputs).find((input) => input.checked);
  return selected ? Number(selected.value) : 1;
}

function createAnswerButtons() {
  answerButtonsContainer.innerHTML = "";
  const precision = getSelectedPrecision();
  const values = [];
  
  if (precision === 1) {
    for (let i = 0; i <= 8; i++) {
      values.push(i);
    }
  } else {
    for (let i = 0; i <= 16; i++) {
      values.push(i * 0.5);
    }
  }
  
  values.forEach(value => {
    const btn = document.createElement("button");
    btn.textContent = value;
    btn.dataset.value = value;
    btn.addEventListener("click", () => submitAnswer(value));
    answerButtonsContainer.appendChild(btn);
  });
}

function copyToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text);
  }
  const temp = document.createElement("textarea");
  temp.value = text;
  document.body.appendChild(temp);
  temp.select();
  document.execCommand("copy");
  document.body.removeChild(temp);
  return Promise.resolve();
}

function saveReport(report) {
  const existing = JSON.parse(localStorage.getItem("cloudReports") || "[]");
  existing.push(report);
  localStorage.setItem("cloudReports", JSON.stringify(existing));
}

function getReports() {
  return JSON.parse(localStorage.getItem("cloudReports") || "[]");
}

function downloadReports(reports) {
  const payload = JSON.stringify(reports, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `cloud-reports-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function buildReport(note) {
  const currentLayer = state.roundData[state.stepIndex];
  const answerValue = Number(answerInput.value);
  const correctValue = state.questionMode === "sky"
    ? 8 - currentLayer.count
    : currentLayer.count;
  return {
    timestamp: new Date().toISOString(),
    round: state.round,
    layer: currentLayer.key,
    layerName: currentLayer.name,
    bias: currentLayer.bias,
    count: currentLayer.count,
    mode: state.mode,
    questionMode: state.questionMode,
    precision: getSelectedPrecision(),
    answer: Number.isFinite(answerValue) ? answerValue : null,
    correct: Number.isFinite(correctValue) ? correctValue : null,
    note: note || "",
  };
}

function newRoundData() {
  const scenarioRoll = Math.random();
  const roundLayers = layers.map((layer) => {
    const count = randomCloudCount();
    return { ...layer, count, bias: "none", cloudPoints: null, cloudRadius: 0 };
  });

  if (scenarioRoll < 0.18) {
    roundLayers[0].count = 0;
    roundLayers[1].count = 0;
    roundLayers[2].count = adjustCountForBias(randomCloudCount(false, true), "horizon");
    roundLayers[2].bias = "horizon";
    return roundLayers;
  }

  if (scenarioRoll < 0.32) {
    roundLayers[0].count = 0;
    return roundLayers;
  }

  if (scenarioRoll < 0.48) {
    roundLayers.forEach((layer) => {
      if (layer.count > 0) {
        layer.bias = "edge";
        layer.count = adjustCountForBias(layer.count, "edge");
      }
    });
  }

  return roundLayers;
}

function buildGridPoints(radius, step) {
  const points = [];
  const map = new Map();
  let gx = 0;
  for (let x = -radius; x <= radius; x += step, gx += 1) {
    let gy = 0;
    for (let y = -radius; y <= radius; y += step, gy += 1) {
      if ((x * x + y * y) <= radius * radius) {
        const key = `${gx},${gy}`;
        map.set(key, points.length);
        points.push({ x, y, gx, gy });
      }
    }
  }
  return { points, map };
}

function generateCloudPoints(count, radius, bias = "none") {
  if (count === 0) {
    return [];
  }
  if (count === 8) {
    return "full";
  }

  const step = Math.max(10, Math.round(radius / 14));
  const { points, map } = buildGridPoints(radius, step);
  const indexedPoints = points.map((point, index) => ({ ...point, index }));
  let candidates = indexedPoints;

  if (bias === "edge") {
    candidates = indexedPoints.filter((point) => {
      const dist = Math.hypot(point.x, point.y);
      return dist >= radius * 0.55;
    });
  }

  if (bias === "horizon") {
    candidates = indexedPoints.filter((point) => {
      const dist = Math.hypot(point.x, point.y);
      return dist >= radius * 0.6 && point.y >= radius * 0.15;
    });
  }

  if (candidates.length === 0) {
    candidates = indexedPoints;
  }

  const candidateIndexSet = new Set(candidates.map((point) => point.index));
  const candidateIndexMap = new Map();
  candidates.forEach((candidate, idx) => {
    candidateIndexMap.set(candidate.index, idx);
  });
  const target = Math.max(1, Math.round(candidates.length * (count / 8)));
  const selected = new Set();
  const frontier = [];

  const seedCount = Math.max(1, Math.round(target / 60));
  for (let i = 0; i < seedCount; i += 1) {
    frontier.push(Math.floor(Math.random() * candidates.length));
  }

  const neighborOffsets = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
  ];

  while (selected.size < target) {
    if (frontier.length === 0) {
      frontier.push(Math.floor(Math.random() * candidates.length));
    }

    const candidateIndex = frontier.splice(Math.floor(Math.random() * frontier.length), 1)[0];
    const index = candidates[candidateIndex].index;
    if (selected.has(index)) {
      continue;
    }
    selected.add(index);

    const point = points[index];
    neighborOffsets.forEach(([dx, dy]) => {
      if (Math.random() < 0.7) {
        const key = `${point.gx + dx},${point.gy + dy}`;
        const neighborIndex = map.get(key);
        if (
          neighborIndex !== undefined
          && candidateIndexSet.has(neighborIndex)
          && !selected.has(neighborIndex)
        ) {
          const neighborCandidateIndex = candidateIndexMap.get(neighborIndex);
          if (neighborCandidateIndex !== undefined) {
            frontier.push(neighborCandidateIndex);
          }
        }
      }
    });

    if (Math.random() < 0.12) {
      frontier.push(Math.floor(Math.random() * candidates.length));
    }
  }

  const baseRadius = step * 0.9;
  return Array.from(selected).map((index) => {
    const point = points[index];
    return {
      x: point.x,
      y: point.y,
      r: baseRadius * (0.65 + Math.random() * 0.8),
      alpha: 0.35 + Math.random() * 0.4,
    };
  });
}

function setMode(value) {
  state.mode = value;
  drawSky();
}

function resetAnswer() {
  resultEl.textContent = "";
  nextBtn.classList.add("hidden");
}

function startRound() {
  state.roundData = newRoundData();
  state.stepIndex = 0;
  if (state.roundAnswers.length === 0) {
    resetLog();
  }
  updateUI();
  drawSky();
  resetAnswer();
}

function updateUI() {
  roundText.textContent = `Round ${state.round}/${state.totalRounds}`;
  const currentLayer = state.roundData[state.stepIndex];
  layerText.textContent = `Now: ${currentLayer.name}`;
  nextBtn.textContent = state.stepIndex < layers.length - 1 ? "Next layer" : "Next round";
  questionLabel.textContent = state.questionMode === "sky"
    ? "How much blue sky in this layer (0-8)?"
    : "How much cloud in this layer (0-8)?";
}

function submitAnswer(value) {
  const isHalfStep = Math.abs(value * 2 - Math.round(value * 2)) < 1e-9;
  if (!Number.isFinite(value) || value < 0 || value > 8 || !isHalfStep) {
    resultEl.textContent = "Invalid value.";
    return;
  }
  const roundAnswers = state.roundAnswers[state.round - 1];
  const currentLayer = state.roundData[state.stepIndex];
  const correctValue = state.questionMode === "sky"
    ? 8 - currentLayer.count
    : currentLayer.count;
  const label = state.questionMode === "sky" ? "Blue sky" : "Cloud";
  resultEl.textContent = `${currentLayer.name} ${label} answer: ${correctValue.toFixed(1)}`;
  const storedValue = state.questionMode === "sky" ? 8 - value : value;
  const isCorrect = Math.abs(storedValue - currentLayer.count) < 1e-9;
  roundAnswers[currentLayer.key] = storedValue;
  roundAnswers[`${currentLayer.key}Correct`] = isCorrect;
  updateLog();
  nextBtn.classList.remove("hidden");
}

function nextStep() {
  if (state.stepIndex < layers.length - 1) {
    state.stepIndex += 1;
    updateUI();
    drawSky();
    resetAnswer();
    return;
  }
  if (state.round < state.totalRounds) {
    state.round += 1;
    startRound();
    return;
  }
  resultEl.textContent = "All rounds complete. Press Restart to practice again.";
  nextBtn.classList.add("hidden");
}

function drawSky() {
  const size = canvas.width;
  const center = size / 2;
  const radius = size * 0.46;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = "#5aa9e6";
  ctx.fillRect(0, 0, size, size);

  const currentLayer = state.roundData[state.stepIndex];
  const layersToDraw = state.mode === "simple"
    ? [currentLayer]
    : state.roundData.slice().reverse();

  layersToDraw.forEach((layer) => {
    if (!layer.cloudPoints || layer.cloudRadius !== radius) {
      layer.cloudPoints = generateCloudPoints(layer.count, radius, layer.bias);
      layer.cloudRadius = radius;
    }
    drawLayer(layer, center, center, radius);
  });

  ctx.restore();
}

function drawLayer(layer, cx, cy, r) {
  if (layer.count === 0) {
    return;
  }
  ctx.save();
  ctx.fillStyle = layer.color;

  if (layer.cloudPoints === "full") {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.shadowColor = layer.color;
  ctx.shadowBlur = r * 0.04;

  layer.cloudPoints.forEach((point) => {
    ctx.globalAlpha = point.alpha;
    ctx.beginPath();
    ctx.arc(cx + point.x, cy + point.y, point.r, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.globalAlpha = 1;

  ctx.restore();
}

const questionModes = document.querySelectorAll("input[name=questionMode]");

modes.forEach((input) => {
  input.addEventListener("change", (event) => setMode(event.target.value));
});

questionModes.forEach((input) => {
  input.addEventListener("change", (event) => {
    state.questionMode = event.target.value;
    updateUI();
  });
});

precisionInputs.forEach((input) => {
  input.addEventListener("change", createAnswerButtons);
});

nextBtn.addEventListener("click", nextStep);
restartBtn.addEventListener("click", () => {
  state.round = 1;
  resetLog();
  startRound();
});

reportBtn.addEventListener("click", () => {
  const note = window.prompt("Describe the issue (optional):", "");
  const report = buildReport(note);
  saveReport(report);
  copyToClipboard(JSON.stringify(report, null, 2))
    .then(() => {
      resultEl.textContent = "Report copied to clipboard.";
    })
    .catch(() => {
      resultEl.textContent = "Report saved locally.";
    });
});

exportBtn.addEventListener("click", () => {
  const reports = getReports();
  if (reports.length === 0) {
    resultEl.textContent = "No reports to export.";
    return;
  }
  downloadReports(reports);
  resultEl.textContent = `Exported ${reports.length} report(s).`;
});

createAnswerButtons();
startRound();

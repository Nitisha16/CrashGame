'use strict';

// ====== Game Configuration ======
const CONFIG = {
    START_BALANCE: 1000,
    RESTART_DELAY: 1500,
    GROWTH_RATE: 0.004,
};

// ====== DOM References ======
const DOM = {
    canvasWrap: document.getElementById('canvas-wrap'),
    balance: document.getElementById('balance'),
    bet: document.getElementById('bet'),
    btnPlace: document.getElementById('btnPlace'),
    btnCash: document.getElementById('btnCash'),
    multiplier: document.getElementById('multiplier'),
    status: document.getElementById('status'),
    round: document.getElementById('round'),
};

// ====== Game State ======
const state = {
    balance: CONFIG.START_BALANCE,
    bet: 0,
    placed: false,
    placedThisRound: 0,
    multiplier: 1.0,
    crashAt: null,
    roundActive: false,
    playerCashed: false,
    restartTimerId: null,
    graphPoints: [],
};

// ====== PIXI Setup ======
const app = new PIXI.Application({
    backgroundAlpha: 0,
    resizeTo: DOM.canvasWrap,
    antialias: true,
});
DOM.canvasWrap.appendChild(app.view);

const container = new PIXI.Container();
app.stage.addChild(container);

const bg = new PIXI.Graphics();
const graph = new PIXI.Graphics();
const bar = new PIXI.Graphics();

container.addChild(bg, graph, bar);

const multiplierText = new PIXI.Text('x1.00', new PIXI.TextStyle({
    fontFamily: 'Inter, Arial, sans-serif',
    fontSize: 48,
    fill: '#e29ac2ff',
    fontWeight: '700',
}));
multiplierText.anchor.set(0.5);
container.addChild(multiplierText);

// ====== Drawing Helpers ======
function drawBackground() {
    const { width: w, height: h } = app.renderer;
    bg.clear();
    bg.beginFill(0x071126, 0.3);
    bg.drawRect(0, 0, w, h);
    bg.endFill();

    bg.lineStyle(1, 0x12324a, 0.06);
    for (let x = 0; x < w; x += 40) bg.lineTo(x, h);
    for (let y = 0; y < h; y += 40) bg.lineTo(w, y);
}

function drawGraph(multiplier) {
    const { width: w, height: h } = app.renderer;
    const safeMultiplier = Math.max(1, multiplier || 1);
    const safeCrash = Math.max(2, state.crashAt || 2);
    const norm = Math.log(safeMultiplier) / Math.log(safeCrash);

    const x = Math.min(w, (state.graphPoints.length / 200) * w);
    const y = h * 0.55 - Math.min(h * 0.55, norm * h * 0.55);

    state.graphPoints.push({ x, y });
    if (state.graphPoints.length > 400) state.graphPoints.shift();

    graph.clear();
    graph.lineStyle(1, 0x142a3a, 0.06);
    for (let gx = 0; gx < w; gx += 50) graph.lineTo(gx, h);
    for (let gy = 0; gy < h; gy += 40) graph.lineTo(w, gy);

    graph.lineStyle(3, 0x5fe2ff, 1);
    graph.moveTo(0, h);
    state.graphPoints.forEach(p => graph.lineTo(p.x, p.y));
}

function drawProgressBar(progress) {
    const { width: w, height: h } = app.renderer;
    bar.clear();
    bar.lineStyle(2, 0xE25BAA, 0.2);
    bar.drawRoundedRect(30, h - 60, w - 60, 16, 8);
    bar.beginFill(0xE25BAA, 0.9);
    bar.drawRoundedRect(
        30, h - 60,
        (w - 60) * Math.min(1, Math.max(0, progress)),
        16, 8
    );
    bar.endFill();
}

function updateLayout() {
    const { width: w, height: h } = app.renderer;
    multiplierText.x = w / 2;
    multiplierText.y = h * 0.18;
    drawProgressBar(0);
}

window.addEventListener('resize', () => {
    drawBackground();
    updateLayout();
});

// ====== Game Logic ======
function generateCrashPoint() {
    const r = Math.random();
    const crash = Math.max(1.0, Math.floor((1 / (1 - r)) * 100) / 100);
    return Math.min(crash, 500);
}

function scheduleNextRound(delay = CONFIG.RESTART_DELAY) {
    clearTimeout(state.restartTimerId);
    state.restartTimerId = setTimeout(startRound, delay);
}

function startRound() {
    clearTimeout(state.restartTimerId);
    Object.assign(state, {
        multiplier: 1.0,
        crashAt: generateCrashPoint(),
        roundActive: true,
        playerCashed: false,
        graphPoints: [],
    });

    if (state.placed) state.placedThisRound = state.bet;

    updateUI('Running', 'Round started', '#8fb0db');
}

function playerBust() {
    updateUI('Busted', `You Lost 💥 (Crashed at x${state.crashAt.toFixed(2)})`, '#ff4444');
    if (state.placed && !state.playerCashed) {
        state.balance -= state.placedThisRound;
        updateBalance();
    }
    resetPlayerState();
}

function cashOut() {
    if (!state.placed || state.playerCashed) return;

    const payout = state.bet * state.multiplier;
    state.balance += payout - state.bet;
    state.playerCashed = true;
    state.roundActive = false;

    updateUI('Cashed Out', `You Won 🎉 Cashed out x${state.multiplier.toFixed(2)} for $${payout.toFixed(2)}`, '#4eff74');
    updateBalance();
    resetPlayerState();
    scheduleNextRound(CONFIG.RESTART_DELAY);
}

function resetPlayerState() {
    state.placed = false;
    state.playerCashed = false;
}

function updateBalance() {
    if (DOM.balance) DOM.balance.textContent = state.balance.toFixed(2);
}

function updateUI(roundText, statusText, color) {
    if (DOM.round) DOM.round.textContent = roundText;
    if (DOM.status) {
        DOM.status.textContent = statusText;
        DOM.status.style.color = color || '#8fb0db';
    }
}

// ====== Event Bindings ======
DOM.btnPlace?.addEventListener('click', () => {
    const value = Number(DOM.bet.value);
    if (value > 0 && value <= state.balance) {
        state.bet = value;
        state.placed = true;
        state.placedThisRound = value;
    }
});

DOM.btnCash?.addEventListener('click', () => {
    if (state.roundActive) cashOut();
});

app.view?.addEventListener('dblclick', () => {
    if (!state.roundActive) startRound();
});

// ====== Game Loop ======
app.ticker.add(delta => {
    if (!state.roundActive) return;

    const growth = CONFIG.GROWTH_RATE * (delta || 1);
    state.multiplier *= 1 + growth;
    multiplierText.text = `x${state.multiplier.toFixed(2)}`;
    if (DOM.multiplier) DOM.multiplier.textContent = multiplierText.text;

    drawGraph(state.multiplier);

    if (state.crashAt && state.multiplier >= state.crashAt) {
        state.roundActive = false;
        playerBust();
        scheduleNextRound(CONFIG.RESTART_DELAY);
    }

    const progress = Math.min(1, state.multiplier / (state.crashAt || 1));
    drawProgressBar(progress);
});

// ====== Initialize ======
function init() {
    updateBalance();
    updateUI('Waiting', 'Waiting to start...', '#8fb0db');
    drawBackground();
    updateLayout();
    scheduleNextRound(2000);
}

init();

// ====== Debug Interface ======
window._pixiCrash = {
    getState: () => ({ ...state }),
    setRandom: fn => { if (typeof fn === 'function') Math.random = fn; },
    forceStart: () => { state.placed = true; state.bet = state.bet || 1; startRound(); },
};

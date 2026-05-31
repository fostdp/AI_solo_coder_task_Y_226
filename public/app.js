const canvas = document.getElementById('simulationCanvas');
const ctx = canvas.getContext('2d');

const state = {
    isRunning: false,
    bambooPosition: 0,
    bambooDirection: 1,
    brineFillLevel: 0,
    currentResults: {
        brineVolume: 0,
        saltYield: 0,
        energyConsumption: 0,
        energyRatio: 0,
        concentration: 0.15,
        liftingMechanics: { brineVolume: 0 },
        evaporationCrystallization: { crystallizationEfficiency: 0, actualConcentration: 0.15 },
        energyModel: { liftingEnergy: 0, evaporationEnergy: 0, totalEnergy: 0, energyRatio: 0, breakdown: {} }
    },
    params: {
        depth: 50,
        bambooCapacity: 10,
        speed: 1,
        baseConcentration: 0.15,
        efficiency: 0.85,
        techniqueId: 'single',
        wellTypeId: 'medium'
    },
    wellTypes: [],
    techniques: [],
    depthYieldChart: null,
    compareAllTechniques: false
};

const elements = {
    wellTypeSelect: document.getElementById('wellTypeSelect'),
    techniqueSelect: document.getElementById('techniqueSelect'),
    depthSlider: document.getElementById('depthSlider'),
    depthValue: document.getElementById('depthValue'),
    capacitySlider: document.getElementById('capacitySlider'),
    capacityValue: document.getElementById('capacityValue'),
    speedSlider: document.getElementById('speedSlider'),
    speedValue: document.getElementById('speedValue'),
    baseConcSlider: document.getElementById('baseConcSlider'),
    baseConcValue: document.getElementById('baseConcValue'),
    effSlider: document.getElementById('effSlider'),
    effValue: document.getElementById('effValue'),
    brineVolume: document.getElementById('brineVolume'),
    concentration: document.getElementById('concentration'),
    crystallizationEff: document.getElementById('crystallizationEff'),
    saltYield: document.getElementById('saltYield'),
    liftingEnergy: document.getElementById('liftingEnergy'),
    evaporationEnergy: document.getElementById('evaporationEnergy'),
    energy: document.getElementById('energy'),
    energyRatio: document.getElementById('energyRatio'),
    bdPotential: document.getElementById('bdPotential'),
    bdPotentialVal: document.getElementById('bdPotentialVal'),
    bdRope: document.getElementById('bdRope'),
    bdRopeVal: document.getElementById('bdRopeVal'),
    bdFriction: document.getElementById('bdFriction'),
    bdFrictionVal: document.getElementById('bdFrictionVal'),
    bdEvap: document.getElementById('bdEvap'),
    bdEvapVal: document.getElementById('bdEvapVal'),
    startBtn: document.getElementById('startBtn'),
    stopBtn: document.getElementById('stopBtn'),
    resetBtn: document.getElementById('resetBtn'),
    snapshotBtn: document.getElementById('snapshotBtn'),
    compareBtn: document.getElementById('compareBtn'),
    snapshotList: document.getElementById('snapshotList'),
    techniqueMatrix: document.getElementById('techniqueMatrix')
};

const COLOR_PALETTE = [
    'rgba(102, 126, 234, 1)',
    'rgba(245, 87, 108, 1)',
    'rgba(254, 225, 64, 1)',
    'rgba(79, 172, 254, 1)',
    'rgba(67, 233, 123, 1)',
    'rgba(240, 147, 251, 1)'
];

const COLOR_PALETTE_ALPHA = [
    'rgba(102, 126, 234, 0.2)',
    'rgba(245, 87, 108, 0.2)',
    'rgba(254, 225, 64, 0.2)',
    'rgba(79, 172, 254, 0.2)',
    'rgba(67, 233, 123, 0.2)',
    'rgba(240, 147, 251, 0.2)'
];

function drawSky() {
    const gradient = ctx.createLinearGradient(0, 0, 0, 200);
    gradient.addColorStop(0, '#87CEEB');
    gradient.addColorStop(1, '#E0F7FA');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, 200);
    
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    drawCloud(100, 60, 50);
    drawCloud(300, 40, 40);
    drawCloud(600, 80, 45);
    
    ctx.beginPath();
    ctx.arc(700, 80, 40, 0, Math.PI * 2);
    ctx.fillStyle = '#FFD700';
    ctx.fill();
    ctx.strokeStyle = '#FFA500';
    ctx.lineWidth = 3;
    ctx.stroke();
}

function drawCloud(x, y, size) {
    ctx.beginPath();
    ctx.arc(x, y, size * 0.5, 0, Math.PI * 2);
    ctx.arc(x + size * 0.4, y - size * 0.2, size * 0.4, 0, Math.PI * 2);
    ctx.arc(x + size * 0.8, y, size * 0.45, 0, Math.PI * 2);
    ctx.arc(x + size * 0.4, y + size * 0.2, size * 0.35, 0, Math.PI * 2);
    ctx.fill();
}

function drawGround() {
    const gradient = ctx.createLinearGradient(0, 200, 0, 280);
    gradient.addColorStop(0, '#8B4513');
    gradient.addColorStop(0.3, '#A0522D');
    gradient.addColorStop(1, '#654321');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 200, canvas.width, 80);
    
    ctx.fillStyle = '#228B22';
    for (let i = 0; i < canvas.width; i += 15) {
        const height = 10 + Math.random() * 10;
        ctx.beginPath();
        ctx.moveTo(i, 200);
        ctx.lineTo(i + 5, 200 - height);
        ctx.lineTo(i + 10, 200);
        ctx.fill();
    }
}

function drawMountains() {
    ctx.fillStyle = '#6B8E6B';
    ctx.beginPath();
    ctx.moveTo(0, 220);
    ctx.lineTo(100, 140);
    ctx.lineTo(200, 180);
    ctx.lineTo(300, 120);
    ctx.lineTo(400, 170);
    ctx.lineTo(500, 130);
    ctx.lineTo(600, 160);
    ctx.lineTo(700, 110);
    ctx.lineTo(800, 150);
    ctx.lineTo(800, 220);
    ctx.closePath();
    ctx.fill();
    
    ctx.fillStyle = '#5F7F5F';
    ctx.beginPath();
    ctx.moveTo(0, 220);
    ctx.lineTo(150, 160);
    ctx.lineTo(250, 190);
    ctx.lineTo(350, 150);
    ctx.lineTo(450, 185);
    ctx.lineTo(550, 145);
    ctx.lineTo(650, 175);
    ctx.lineTo(750, 135);
    ctx.lineTo(800, 160);
    ctx.lineTo(800, 220);
    ctx.closePath();
    ctx.fill();
}

function drawSaltWell() {
    const wellX = 400;
    const wellY = 240;
    const wellWidth = 80;
    
    ctx.fillStyle = '#696969';
    ctx.strokeStyle = '#4a4a4a';
    ctx.lineWidth = 2;
    
    ctx.beginPath();
    if (ctx.roundRect) {
        ctx.roundRect(wellX - wellWidth/2 - 10, wellY - 20, wellWidth + 20, 30, 5);
    } else {
        ctx.rect(wellX - wellWidth/2 - 10, wellY - 20, wellWidth + 20, 30);
    }
    ctx.fill();
    ctx.stroke();
    
    ctx.fillStyle = '#2F4F4F';
    ctx.fillRect(wellX - wellWidth/2, wellY, wellWidth, 320);
    
    ctx.strokeStyle = '#1a3030';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(wellX - wellWidth/2 + 5, wellY + 20 + i * 40);
        ctx.lineTo(wellX + wellWidth/2 - 5, wellY + 20 + i * 40);
        ctx.stroke();
    }
    
    const brineGradient = ctx.createLinearGradient(wellX - wellWidth/2 + 5, 400, wellX + wellWidth/2 - 5, 560);
    brineGradient.addColorStop(0, 'rgba(100, 149, 237, 0.7)');
    brineGradient.addColorStop(0.5, 'rgba(70, 130, 180, 0.8)');
    brineGradient.addColorStop(1, 'rgba(47, 79, 79, 0.9)');
    ctx.fillStyle = brineGradient;
    ctx.fillRect(wellX - wellWidth/2 + 5, 400, wellWidth - 10, 160);
    
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    for (let i = 0; i < 20; i++) {
        const bx = wellX - wellWidth/2 + 10 + Math.random() * (wellWidth - 20);
        const by = 410 + Math.random() * 140;
        ctx.beginPath();
        ctx.arc(bx, by, 2 + Math.random() * 3, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawSkyCrane() {
    const baseX = 400;
    const baseY = 200;
    const height = 180;
    const width = 120;
    
    ctx.strokeStyle = '#8B4513';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    ctx.beginPath();
    ctx.moveTo(baseX - width/2, baseY);
    ctx.lineTo(baseX, baseY - height);
    ctx.lineTo(baseX + width/2, baseY);
    ctx.stroke();
    
    ctx.strokeStyle = '#654321';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(baseX - width/3, baseY - height * 0.4);
    ctx.lineTo(baseX + width/3, baseY - height * 0.4);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(baseX - width/4, baseY - height * 0.7);
    ctx.lineTo(baseX + width/4, baseY - height * 0.7);
    ctx.stroke();
    
    ctx.fillStyle = '#8B4513';
    ctx.beginPath();
    ctx.arc(baseX, baseY - height, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#654321';
    ctx.lineWidth = 3;
    ctx.stroke();
    
    ctx.fillStyle = '#654321';
    ctx.beginPath();
    ctx.arc(baseX, baseY - height, 8, 0, Math.PI * 2);
    ctx.fill();
}

function drawRope(bambooY) {
    const topX = 400;
    const topY = 20;
    
    ctx.strokeStyle = '#8B4513';
    ctx.lineWidth = 3;
    
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.lineTo(topX, bambooY - 10);
    ctx.stroke();
    
    ctx.strokeStyle = '#D2691E';
    ctx.lineWidth = 2;
    for (let y = topY + 20; y < bambooY - 20; y += 15) {
        ctx.beginPath();
        ctx.moveTo(topX - 3, y);
        ctx.lineTo(topX + 3, y + 5);
        ctx.stroke();
    }
}

function drawBambooTube(y, fillLevel) {
    const x = 400;
    const width = 30;
    const height = 60;
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.beginPath();
    ctx.ellipse(x + 3, y + height/2 + 3, width/2, height/2, 0, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.strokeStyle = '#228B22';
    ctx.lineWidth = 3;
    ctx.fillStyle = '#90EE90';
    
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - width/2, y, width, height, 5) : ctx.rect(x - width/2, y, width, height);
    ctx.fill();
    ctx.stroke();
    
    const brineHeight = fillLevel * (height - 10);
    if (brineHeight > 0) {
        ctx.fillStyle = 'rgba(65, 105, 225, 0.7)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x - width/2 + 3, y + height - brineHeight - 5, width - 6, brineHeight, 3) : ctx.rect(x - width/2 + 3, y + height - brineHeight - 5, width - 6, brineHeight);
        ctx.fill();
    }
    
    ctx.fillStyle = '#8B4513';
    ctx.beginPath();
    ctx.ellipse(x, y, width/2, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#228B22';
    for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x - width/2 - 2, y + 15 + i * 15, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + width/2 + 2, y + 15 + i * 15, 3, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawBrineCollector() {
    const x = 620;
    const y = 450;
    const width = 80;
    const height = 80;
    
    ctx.fillStyle = '#8B4513';
    ctx.strokeStyle = '#654321';
    ctx.lineWidth = 3;
    
    ctx.beginPath();
    ctx.moveTo(x - width/2, y);
    ctx.lineTo(x - width/2 + 10, y + height);
    ctx.lineTo(x + width/2 - 10, y + height);
    ctx.lineTo(x + width/2, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    
    const fillHeight = state.brineFillLevel * (height - 20);
    if (fillHeight > 0) {
        const brineGradient = ctx.createLinearGradient(x, y + height - fillHeight, x, y + height);
        brineGradient.addColorStop(0, 'rgba(65, 105, 225, 0.5)');
        brineGradient.addColorStop(1, 'rgba(30, 60, 150, 0.7)');
        ctx.fillStyle = brineGradient;
        ctx.beginPath();
        const w1 = width - 20 + (fillHeight / (height - 20)) * 20;
        ctx.rect(x - w1/2, y + height - fillHeight, w1, fillHeight);
        ctx.fill();
    }
    
    ctx.font = 'bold 12px Arial';
    ctx.fillStyle = '#333';
    ctx.textAlign = 'center';
    ctx.fillText('卤水池', x, y + height + 20);
}

function drawWorkers() {
    drawWorker(150, 420);
    drawWorker(250, 450, true);
}

function drawWorker(x, y, isRight = false) {
    ctx.fillStyle = '#DEB887';
    ctx.beginPath();
    ctx.arc(x, y - 30, 12, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#8B0000';
    ctx.beginPath();
    ctx.arc(x, y - 35, 10, Math.PI, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#4169E1';
    ctx.fillRect(x - 10, y - 18, 20, 30);
    
    ctx.fillStyle = '#8B4513';
    ctx.fillRect(x - 12, y + 12, 8, 20);
    ctx.fillRect(x + 4, y + 12, 8, 20);
    
    if (isRight) {
        ctx.strokeStyle = '#8B4513';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x + 30, y - 30);
        ctx.stroke();
    }
}

function drawDepthIndicator() {
    const x = 60;
    const topY = 220;
    const bottomY = 540;
    
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, topY);
    ctx.lineTo(x, bottomY);
    ctx.stroke();
    
    for (let i = 0; i <= 5; i++) {
        const y = topY + (bottomY - topY) * (i / 5);
        const depth = 150 - i * 30;
        
        ctx.beginPath();
        ctx.moveTo(x - 8, y);
        ctx.lineTo(x + 8, y);
        ctx.stroke();
        
        ctx.font = '10px Arial';
        ctx.fillStyle = '#333';
        ctx.textAlign = 'right';
        ctx.fillText(depth + 'm', x - 12, y + 3);
    }
    
    const bambooY = 20 + state.bambooPosition * (540 - 20);
    const currentDepth = Math.round(state.bambooPosition * state.params.depth);
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.moveTo(x + 10, bambooY - 5);
    ctx.lineTo(x + 25, bambooY);
    ctx.lineTo(x + 10, bambooY + 5);
    ctx.closePath();
    ctx.fill();
    
    ctx.font = 'bold 11px Arial';
    ctx.fillStyle = '#ff6b6b';
    ctx.textAlign = 'left';
    ctx.fillText(currentDepth + 'm', x + 30, bambooY + 4);
}

function drawScene() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    drawSky();
    drawMountains();
    drawGround();
    drawSaltWell();
    drawSkyCrane();
    drawBrineCollector();
    drawWorkers();
    drawDepthIndicator();
    
    const bambooY = 20 + state.bambooPosition * (540 - 20);
    drawRope(bambooY);
    drawBambooTube(bambooY, state.bambooPosition > 0.7 ? 1 : state.bambooPosition * 1.4);
    
    ctx.font = 'bold 14px Arial';
    ctx.fillStyle = '#333';
    ctx.textAlign = 'center';
    
    if (state.isRunning) {
        ctx.fillStyle = '#28a745';
        ctx.fillText('● 汲卤运行中', canvas.width / 2, 30);
    } else {
        ctx.fillStyle = '#6c757d';
        ctx.fillText('○ 已停止', canvas.width / 2, 30);
    }
    
    ctx.font = '12px Arial';
    ctx.fillStyle = '#555';
    ctx.fillText(`井型: ${getWellTypeName()} | 工艺: ${getTechniqueName()}`, canvas.width / 2, 50);
}

function getWellTypeName() {
    const well = state.wellTypes.find(w => w.id === state.params.wellTypeId);
    return well ? well.name : '自定义';
}

function getTechniqueName() {
    const tech = state.techniques.find(t => t.id === state.params.techniqueId);
    return tech ? tech.name : '自定义';
}

function updateAnimation() {
    if (!state.isRunning) return;
    
    const speed = 0.005 * state.params.speed;
    
    if (state.bambooDirection > 0) {
        state.bambooPosition += speed;
        if (state.bambooPosition >= 1) {
            state.bambooPosition = 1;
            state.bambooDirection = -1;
        }
    } else {
        state.bambooPosition -= speed;
        if (state.bambooPosition <= 0) {
            state.bambooPosition = 0;
            state.bambooDirection = 1;
            
            const fillAmount = state.currentResults.brineVolume / 100;
            state.brineFillLevel = Math.min(1, state.brineFillLevel + fillAmount * 0.1);
            
            calculateResults();
        }
    }
}

async function calculateResults() {
    try {
        const response = await fetch('/api/calculate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                depth: state.params.depth,
                bambooCapacity: state.params.bambooCapacity,
                baseConcentration: state.params.baseConcentration,
                efficiency: state.params.efficiency,
                techniqueId: state.params.techniqueId
            })
        });
        
        const results = await response.json();
        state.currentResults = results;
        
        updateDisplay();
    } catch (error) {
        console.error('计算错误:', error);
    }
}

function updateDisplay() {
    const r = state.currentResults;
    const evap = r.evaporationCrystallization || {};
    const energy = r.energyModel || {};
    const breakdown = energy.breakdown || {};

    elements.brineVolume.textContent = r.brineVolume.toFixed(2);
    elements.concentration.textContent = (r.concentration * 100).toFixed(2);
    elements.crystallizationEff.textContent = ((evap.crystallizationEfficiency || 0) * 100).toFixed(1);
    elements.saltYield.textContent = r.saltYield.toFixed(2);
    elements.liftingEnergy.textContent = (energy.liftingEnergy || 0).toFixed(2);
    elements.evaporationEnergy.textContent = (energy.evaporationEnergy || 0).toFixed(2);
    elements.energy.textContent = r.energyConsumption.toFixed(2);
    elements.energyRatio.textContent = (r.energyRatio || 0).toFixed(2);

    const total = Math.max(0.01, (breakdown.potentialEnergy || 0) + (breakdown.ropeEnergy || 0) + (breakdown.frictionEnergy || 0) + (breakdown.evaporationEnergy || 0));
    const pctPotential = ((breakdown.potentialEnergy || 0) / total) * 100;
    const pctRope = ((breakdown.ropeEnergy || 0) / total) * 100;
    const pctFriction = ((breakdown.frictionEnergy || 0) / total) * 100;
    const pctEvap = ((breakdown.evaporationEnergy || 0) / total) * 100;

    elements.bdPotential.style.width = pctPotential + '%';
    elements.bdPotentialVal.textContent = (breakdown.potentialEnergy || 0).toFixed(1);
    elements.bdRope.style.width = pctRope + '%';
    elements.bdRopeVal.textContent = (breakdown.ropeEnergy || 0).toFixed(1);
    elements.bdFriction.style.width = pctFriction + '%';
    elements.bdFrictionVal.textContent = (breakdown.frictionEnergy || 0).toFixed(1);
    elements.bdEvap.style.width = pctEvap + '%';
    elements.bdEvapVal.textContent = (breakdown.evaporationEnergy || 0).toFixed(1);
}

async function loadWellTypes() {
    try {
        const response = await fetch('/api/well-types');
        state.wellTypes = await response.json();
        
        elements.wellTypeSelect.innerHTML = state.wellTypes.map(w => 
            `<option value="${w.id}">${w.name} (${w.depth}m, ${(w.base_concentration * 100).toFixed(0)}%)</option>`
        ).join('');
    } catch (error) {
        console.error('加载井型失败:', error);
    }
}

async function loadTechniques() {
    try {
        const response = await fetch('/api/techniques');
        state.techniques = await response.json();
        
        elements.techniqueSelect.innerHTML = state.techniques.map(t => 
            `<option value="${t.id}">${t.name}</option>`
        ).join('');
    } catch (error) {
        console.error('加载工艺失败:', error);
    }
}

async function loadDepthYieldCurve() {
    try {
        if (state.compareAllTechniques) {
            await loadAllTechniquesCurves();
            return;
        }
        
        const params = new URLSearchParams({
            bambooCapacity: state.params.bambooCapacity,
            baseConcentration: state.params.baseConcentration,
            efficiency: state.params.efficiency,
            techniqueId: state.params.techniqueId
        });
        
        const response = await fetch(`/api/depth-yield-curve?${params}`);
        const data = await response.json();
        
        updateDepthYieldChart([{
            label: data.technique,
            data: data.data,
            color: COLOR_PALETTE[0],
            colorAlpha: COLOR_PALETTE_ALPHA[0]
        }]);
    } catch (error) {
        console.error('加载深度曲线失败:', error);
    }
}

async function loadAllTechniquesCurves() {
    try {
        const datasets = [];
        for (let i = 0; i < state.techniques.length; i++) {
            const tech = state.techniques[i];
            const params = new URLSearchParams({
                bambooCapacity: state.params.bambooCapacity,
                baseConcentration: state.params.baseConcentration,
                efficiency: state.params.efficiency,
                techniqueId: tech.id
            });
            
            const response = await fetch(`/api/depth-yield-curve?${params}`);
            const data = await response.json();
            
            datasets.push({
                label: data.technique,
                data: data.data,
                color: COLOR_PALETTE[i % COLOR_PALETTE.length],
                colorAlpha: COLOR_PALETTE_ALPHA[i % COLOR_PALETTE_ALPHA.length]
            });
        }
        
        updateDepthYieldChart(datasets);
    } catch (error) {
        console.error('加载多工艺曲线失败:', error);
    }
}

function updateDepthYieldChart(datasets) {
    const ctxChart = document.getElementById('depthYieldChart').getContext('2d');
    
    if (state.depthYieldChart) {
        state.depthYieldChart.destroy();
    }
    
    const chartDatasets = datasets.map((ds, idx) => ({
        label: ds.label + ' - 产盐量 (kg)',
        data: ds.data.map(d => ({ x: d.depth, y: d.saltYield })),
        borderColor: ds.color,
        backgroundColor: ds.colorAlpha,
        fill: true,
        tension: 0.3,
        yAxisID: 'y'
    }));
    
    if (datasets.length === 1) {
        chartDatasets.push({
            label: '能耗 (kJ)',
            data: datasets[0].data.map(d => ({ x: d.depth, y: d.energyConsumption })),
            borderColor: 'rgba(245, 87, 108, 1)',
            backgroundColor: 'rgba(245, 87, 108, 0.1)',
            fill: false,
            tension: 0.3,
            yAxisID: 'y1',
            borderDash: [5, 5]
        });
    }
    
    state.depthYieldChart = new Chart(ctxChart, {
        type: 'line',
        data: {
            datasets: chartDatasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            scales: {
                x: {
                    type: 'linear',
                    title: { display: true, text: '深度 (m)' },
                    min: 10,
                    max: 150
                },
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    title: { display: true, text: '产盐量 (kg)' }
                },
                y1: datasets.length === 1 ? {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: { display: true, text: '能耗 (kJ)' },
                    grid: { drawOnChartArea: false }
                } : undefined
            },
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { font: { size: 10 } }
                }
            }
        }
    });
}

async function loadTechniqueMatrix() {
    try {
        const response = await fetch('/api/well-technique-matrix');
        const matrix = await response.json();
        
        if (matrix.length === 0) {
            elements.techniqueMatrix.innerHTML = '<p class="empty-text">暂无数据</p>';
            return;
        }
        
        const maxScore = Math.max(...matrix.map(m => m.score));
        const minScore = Math.min(...matrix.map(m => m.score));
        
        let html = '<table class="matrix-table"><thead><tr><th>井型</th><th>工艺</th><th>深度</th><th>产盐</th><th>能耗</th><th>能耗比</th><th>性价比</th></tr></thead><tbody>';
        
        for (const row of matrix) {
            let rowClass = '';
            if (row.score === maxScore) rowClass = 'best';
            else if (row.score === minScore) rowClass = 'worst';
            
            html += `<tr class="${rowClass}">
                <td>${row.wellTypeName}</td>
                <td>${row.techniqueName}</td>
                <td>${row.depth}m</td>
                <td>${row.saltYield.toFixed(2)}</td>
                <td>${row.energyConsumption.toFixed(1)}</td>
                <td>${row.energyRatio.toFixed(2)}</td>
                <td>${row.score.toFixed(3)}</td>
            </tr>`;
        }
        
        html += '</tbody></table>';
        html += '<div style="margin-top:8px;font-size:0.7em;color:#666"><span style="background:#d4edda;padding:2px 6px;border-radius:3px">绿色最优</span> <span style="background:#f8d7da;padding:2px 6px;border-radius:3px">红色最差</span></div>';
        elements.techniqueMatrix.innerHTML = html;
    } catch (error) {
        console.error('加载工艺矩阵失败:', error);
        elements.techniqueMatrix.innerHTML = '<p class="empty-text">加载失败</p>';
    }
}

async function loadSnapshots() {
    try {
        const response = await fetch('/api/snapshots?limit=10');
        const snapshots = await response.json();
        
        if (snapshots.length === 0) {
            elements.snapshotList.innerHTML = '<p class="empty-text">暂无快照记录</p>';
            return;
        }
        
        elements.snapshotList.innerHTML = snapshots.map(s => {
            const ratio = s.energy_ratio || (s.salt_yield > 0 ? (s.energy_consumption / s.salt_yield).toFixed(2) : 'N/A');
            const conc = ((s.actual_concentration || s.base_concentration || 0) * 100).toFixed(1);
            return `
            <div class="snapshot-item">
                <div class="time">${new Date(s.timestamp).toLocaleString('zh-CN')}</div>
                <div class="stats">
                    <span>深度: ${s.depth}m</span>
                    <span>容量: ${s.bamboo_capacity}L</span>
                    <span>浓度: ${conc}%</span>
                </div>
                <div class="stats">
                    <span>产盐: ${s.salt_yield}kg</span>
                    <span>卤水: ${s.brine_volume}L</span>
                </div>
                <div class="stats">
                    <span>提升: ${s.lifting_energy || '0'}kJ</span>
                    <span>蒸发: ${s.evaporation_energy || '0'}kJ</span>
                    <span>总耗: ${s.energy_consumption}kJ</span>
                </div>
                <div class="stats">
                    <span class="ratio-tag">能耗比: ${ratio} kJ/kg</span>
                </div>
            </div>
        `}).join('');
    } catch (error) {
        console.error('加载快照失败:', error);
    }
}

async function saveSnapshot() {
    try {
        await fetch('/api/snapshot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                depth: state.params.depth,
                bambooCapacity: state.params.bambooCapacity,
                baseConcentration: state.params.baseConcentration,
                efficiency: state.params.efficiency,
                techniqueId: state.params.techniqueId
            })
        });
        loadSnapshots();
    } catch (error) {
        console.error('保存快照失败:', error);
    }
}

function initEventListeners() {
    elements.wellTypeSelect.addEventListener('change', (e) => {
        state.params.wellTypeId = e.target.value;
        const well = state.wellTypes.find(w => w.id === e.target.value);
        if (well) {
            state.params.depth = well.depth;
            state.params.baseConcentration = well.base_concentration;
            
            elements.depthSlider.value = well.depth;
            elements.depthValue.textContent = well.depth;
            elements.baseConcSlider.value = well.base_concentration * 100;
            elements.baseConcValue.textContent = (well.base_concentration * 100).toFixed(0);
        }
        recalculateAll();
    });
    
    elements.techniqueSelect.addEventListener('change', (e) => {
        state.params.techniqueId = e.target.value;
        recalculateAll();
    });
    
    elements.depthSlider.addEventListener('input', (e) => {
        state.params.depth = parseInt(e.target.value);
        elements.depthValue.textContent = state.params.depth;
        if (!state.isRunning) recalculateAll();
    });
    
    elements.capacitySlider.addEventListener('input', (e) => {
        state.params.bambooCapacity = parseInt(e.target.value);
        elements.capacityValue.textContent = state.params.bambooCapacity;
        if (!state.isRunning) recalculateAll();
    });
    
    elements.speedSlider.addEventListener('input', (e) => {
        state.params.speed = parseFloat(e.target.value);
        elements.speedValue.textContent = state.params.speed.toFixed(1);
    });
    
    elements.baseConcSlider.addEventListener('input', (e) => {
        state.params.baseConcentration = parseInt(e.target.value) / 100;
        elements.baseConcValue.textContent = e.target.value;
        recalculateAll();
    });
    
    elements.effSlider.addEventListener('input', (e) => {
        state.params.efficiency = parseInt(e.target.value) / 100;
        elements.effValue.textContent = e.target.value;
        recalculateAll();
    });
    
    elements.startBtn.addEventListener('click', () => {
        state.isRunning = true;
        elements.startBtn.disabled = true;
        elements.stopBtn.disabled = false;
    });
    
    elements.stopBtn.addEventListener('click', () => {
        state.isRunning = false;
        elements.startBtn.disabled = false;
        elements.stopBtn.disabled = true;
    });
    
    elements.resetBtn.addEventListener('click', () => {
        state.isRunning = false;
        state.bambooPosition = 0;
        state.bambooDirection = 1;
        state.brineFillLevel = 0;
        elements.startBtn.disabled = false;
        elements.stopBtn.disabled = true;
        recalculateAll();
    });
    
    elements.snapshotBtn.addEventListener('click', saveSnapshot);
    
    elements.compareBtn.addEventListener('click', () => {
        state.compareAllTechniques = !state.compareAllTechniques;
        elements.compareBtn.textContent = state.compareAllTechniques ? '📊 仅显示当前工艺' : '🔄 对比所有工艺';
        loadDepthYieldCurve();
    });
}

function recalculateAll() {
    calculateResults();
    loadDepthYieldCurve();
}

function animationLoop() {
    updateAnimation();
    drawScene();
    requestAnimationFrame(animationLoop);
}

async function init() {
    await Promise.all([
        loadWellTypes(),
        loadTechniques()
    ]);
    
    initEventListeners();
    recalculateAll();
    loadTechniqueMatrix();
    loadSnapshots();
    animationLoop();
    
    setInterval(loadTechniqueMatrix, 60000);
}

init();

const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:8080';
const SNAPSHOTS_FILE = path.join(__dirname, 'data', 'snapshots.json');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const failures = [];

function assert(condition, testName, detail) {
    totalTests++;
    if (condition) {
        passedTests++;
        console.log(`  ✅ PASS: ${testName}`);
    } else {
        failedTests++;
        const msg = detail || '';
        failures.push({ testName, detail: msg });
        console.log(`  ❌ FAIL: ${testName} — ${msg}`);
    }
}

function post(url, body) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify(body);
        const parsed = new URL(url);
        const options = {
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.pathname,
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
        };
        const req = http.request(options, res => {
            let buf = '';
            res.on('data', chunk => buf += chunk);
            res.on('end', () => {
                try { resolve(JSON.parse(buf)); }
                catch (e) { reject(new Error('Invalid JSON: ' + buf)); }
            });
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

function get(url) {
    return new Promise((resolve, reject) => {
        http.get(url, res => {
            let buf = '';
            res.on('data', chunk => buf += chunk);
            res.on('end', () => {
                try { resolve(JSON.parse(buf)); }
                catch (e) { reject(new Error('Invalid JSON: ' + buf)); }
            });
        }).on('error', reject);
    });
}

async function testFrameworkInfo() {
    console.log('\n========================================================');
    console.log('  测试0: 古代盐业框架信息');
    console.log('========================================================');

    const info = await get(`${BASE}/api/framework`);
    assert(
        info.version && typeof info.version === 'string',
        '框架版本信息存在',
        `version=${info.version}`
    );
    assert(
        info.constants && typeof info.constants.g === 'number',
        '物理常量存在',
        `g=${info.constants.g}, brineDensity=${info.constants.brineDensity}`
    );
}

async function testConcentrationAffectsSaltYield() {
    console.log('\n========================================================');
    console.log('  测试1: 卤水浓度从5%→20%变化时产盐量应单调递增');
    console.log('========================================================');

    const depths = [30, 50, 100, 150];
    const capacities = [5, 10, 20];

    for (const depth of depths) {
        for (const capacity of capacities) {
            const results = [];
            const concentrations = [0.05, 0.10, 0.15, 0.20];

            for (const conc of concentrations) {
                const res = await post(`${BASE}/api/calculate`, {
                    depth,
                    bambooCapacity: capacity,
                    baseConcentration: conc,
                    efficiency: 0.85
                });
                results.push({ concentration: conc, saltYield: res.saltYield, brineVolume: res.brineVolume });
            }

            const label = `深度${depth}m/容量${capacity}L`;
            for (let i = 1; i < results.length; i++) {
                const prev = results[i - 1];
                const curr = results[i];
                assert(
                    curr.saltYield > prev.saltYield,
                    `${label} 浓度${(prev.concentration * 100).toFixed(0)}%→${(curr.concentration * 100).toFixed(0)}% 产盐递增`,
                    `产盐量 ${prev.saltYield}kg → ${curr.saltYield}kg (浓度 ${prev.concentration} → ${curr.concentration})`
                );
            }

            const last = results[results.length - 1];
            assert(
                last.saltYield > results[0].saltYield,
                `${label} 浓度5%→20%总增幅为正`,
                `5%时 ${results[0].saltYield}kg, 20%时 ${last.saltYield}kg`
            );
        }
    }

    console.log('\n  --- 单独验证: 浓度变化但产盐量不变(旧Bug)的场景 ---');
    const lowConc = await post(`${BASE}/api/calculate`, {
        depth: 50, bambooCapacity: 10, baseConcentration: 0.05, efficiency: 0.85
    });
    const highConc = await post(`${BASE}/api/calculate`, {
        depth: 50, bambooCapacity: 10, baseConcentration: 0.20, efficiency: 0.85
    });
    assert(
        highConc.saltYield > lowConc.saltYield,
        '浓度5%→20% 产盐量必须增加(验证Bug1修复)',
        `5%: saltYield=${lowConc.saltYield}, 20%: saltYield=${highConc.saltYield}, 差值=${(highConc.saltYield - lowConc.saltYield).toFixed(4)}`
    );
    assert(
        highConc.saltYield / lowConc.saltYield > 3,
        '浓度5%→20% 产盐增幅应>3倍(线性比例)',
        `实际比=${(highConc.saltYield / lowConc.saltYield).toFixed(2)}`
    );

    console.log('\n  --- 新模型字段验证: evaporationCrystallization ---');
    assert(
        lowConc.evaporationCrystallization && typeof lowConc.evaporationCrystallization.crystallizationEfficiency === 'number',
        '/api/calculate 响应包含 evaporationCrystallization 模型',
        `crystallizationEfficiency=${lowConc.evaporationCrystallization.crystallizationEfficiency}`
    );
    assert(
        lowConc.evaporationCrystallization.actualConcentration > 0,
        '蒸发结晶模型包含实际浓度',
        `actualConcentration=${lowConc.evaporationCrystallization.actualConcentration}`
    );
    assert(
        highConc.evaporationCrystallization.crystallizationEfficiency > lowConc.evaporationCrystallization.crystallizationEfficiency,
        '浓度越高 结晶效率越高',
        `5%结晶效率=${lowConc.evaporationCrystallization.crystallizationEfficiency}, 20%=${highConc.evaporationCrystallization.crystallizationEfficiency}`
    );
}

async function testDepthAffectsEnergyConsumption() {
    console.log('\n========================================================');
    console.log('  测试2: 汲卤深度从50m→100m时能耗应增加(非线性)');
    console.log('========================================================');

    const concentrations = [0.10, 0.15, 0.20];
    const capacities = [5, 10, 20, 30];

    for (const conc of concentrations) {
        for (const capacity of capacities) {
            const res50 = await post(`${BASE}/api/calculate`, {
                depth: 50, bambooCapacity: capacity, baseConcentration: conc, efficiency: 0.85
            });
            const res100 = await post(`${BASE}/api/calculate`, {
                depth: 100, bambooCapacity: capacity, baseConcentration: conc, efficiency: 0.85
            });

            const label = `浓度${(conc * 100).toFixed(0)}%/容量${capacity}L`;
            assert(
                res100.energyConsumption > res50.energyConsumption,
                `${label} 深度50m→100m 能耗递增`,
                `50m: ${res50.energyConsumption}kJ, 100m: ${res100.energyConsumption}kJ`
            );
        }
    }

    console.log('\n  --- 非线性验证: 深度翻倍能耗应>2倍(含绳重+摩擦二次项) ---');
    const depths = [25, 50, 75, 100, 125, 150];
    const energyResults = [];
    for (const d of depths) {
        const res = await post(`${BASE}/api/calculate`, {
            depth: d, bambooCapacity: 10, baseConcentration: 0.15, efficiency: 0.85
        });
        energyResults.push({ depth: d, energy: res.energyConsumption });
    }

    for (let i = 1; i < energyResults.length; i++) {
        const prev = energyResults[i - 1];
        const curr = energyResults[i];
        assert(
            curr.energy > prev.energy,
            `深度${prev.depth}m→${curr.depth}m 能耗单调递增`,
            `${prev.depth}m: ${prev.energy}kJ, ${curr.depth}m: ${curr.energy}kJ`
        );
    }

    const e50 = energyResults.find(r => r.depth === 50);
    const e100 = energyResults.find(r => r.depth === 100);
    assert(
        e100.energy > e50.energy * 2,
        '深度翻倍(50→100) 能耗增幅>2倍(非线性二次项)',
        `50m: ${e50.energy}kJ, 100m: ${e100.energy}kJ, 比值=${(e100.energy / e50.energy).toFixed(2)}`
    );

    const e25 = energyResults.find(r => r.depth === 25);
    const e50b = energyResults.find(r => r.depth === 50);
    assert(
        e50b.energy > e25.energy * 2,
        '深度翻倍(25→50) 能耗增幅>2倍(非线性二次项)',
        `25m: ${e25.energy}kJ, 50m: ${e50b.energy}kJ, 比值=${(e50b.energy / e25.energy).toFixed(2)}`
    );

    console.log('\n  --- 势能计算完整性验证 ---');
    const res10 = await post(`${BASE}/api/calculate`, {
        depth: 10, bambooCapacity: 10, baseConcentration: 0.15, efficiency: 0.85
    });
    const res150 = await post(`${BASE}/api/calculate`, {
        depth: 150, bambooCapacity: 10, baseConcentration: 0.15, efficiency: 0.85
    });
    assert(
        res150.energyConsumption > 0 && res10.energyConsumption > 0,
        '所有深度下能耗均为正值',
        `10m: ${res10.energyConsumption}kJ, 150m: ${res150.energyConsumption}kJ`
    );
    assert(
        res150.energyConsumption / res10.energyConsumption > 5,
        '深度150m vs 10m 能耗比>5 (深井高耗能)',
        `比值=${(res150.energyConsumption / res10.energyConsumption).toFixed(2)}`
    );

    console.log('\n  --- 新模型字段验证: liftingMechanics + energyConsumption ---');
    const resMed = await post(`${BASE}/api/calculate`, {
        depth: 80, bambooCapacity: 12, baseConcentration: 0.15, efficiency: 0.85
    });
    assert(
        resMed.liftingMechanics && typeof resMed.liftingMechanics.brineVolume === 'number',
        '/api/calculate 响应包含 liftingMechanics 提升机械模型',
        `brineVolume=${resMed.liftingMechanics.brineVolume}`
    );
    assert(
        resMed.energyModel && typeof resMed.energyModel.liftingEnergy === 'number',
        '/api/calculate 响应包含 energyModel 能耗模型',
        `liftingEnergy=${resMed.energyModel.liftingEnergy}, evaporationEnergy=${resMed.energyModel.evaporationEnergy}`
    );
    assert(
        resMed.energyModel.breakdown && typeof resMed.energyModel.breakdown.potentialEnergy === 'number',
        '能耗模型包含 breakdown 分项',
        `potential=${resMed.energyModel.breakdown.potentialEnergy}, rope=${resMed.energyModel.breakdown.ropeEnergy}`
    );
    assert(
        resMed.energyModel.liftingEnergy > resMed.energyModel.breakdown.potentialEnergy,
        '提升能耗 > 单纯势能 (包含绳重和摩擦)',
        `lifting=${resMed.energyModel.liftingEnergy} > potential=${resMed.energyModel.breakdown.potentialEnergy}`
    );
    assert(
        typeof resMed.energyRatio === 'number' && resMed.energyRatio > 0,
        '/api/calculate 顶层包含 energyRatio 字段',
        `energyRatio=${resMed.energyRatio}`
    );
}

async function testConcentrationCurveAPI() {
    console.log('\n========================================================');
    console.log('  测试4: 浓度曲线存储API');
    console.log('========================================================');

    const concentrations = [5, 10, 15, 20, 25, 30];
    for (const conc of concentrations) {
        const curve = await get(`${BASE}/api/concentration-curve/${conc}`);
        assert(
            curve.depthFactors && Array.isArray(curve.depthFactors),
            `浓度${conc}% 曲线返回 depthFactors 数组`,
            `depthFactors 长度=${curve.depthFactors ? curve.depthFactors.length : 'undefined'}`
        );
        assert(
            curve.depthFactors.length > 0 && curve.depthFactors[0].depth === 10,
            `浓度${conc}% 曲线首项为深度10m`,
            `首项深度=${curve.depthFactors[0] ? curve.depthFactors[0].depth : 'N/A'}`
        );
        assert(
            typeof curve.depthFactors[0].saltEfficiency === 'number',
            `浓度${conc}% 曲线包含 saltEfficiency`,
            `saltEfficiency=${curve.depthFactors[0].saltEfficiency}`
        );
    }

    const savedCurve = await post(`${BASE}/api/concentration-curve/15`, {});
    assert(
        savedCurve.baseConcentration === 0.15,
        '保存曲线返回正确的 baseConcentration',
        `baseConcentration=${savedCurve.baseConcentration}`
    );
    assert(
        savedCurve.depthFactors.length >= 14,
        '保存曲线包含完整深度序列(10m-150m)',
        `depthFactors 长度=${savedCurve.depthFactors.length}`
    );

    const lowConcCurve = await get(`${BASE}/api/concentration-curve/5`);
    const highConcCurve = await get(`${BASE}/api/concentration-curve/30`);
    assert(
        highConcCurve.depthFactors[0].saltEfficiency > lowConcCurve.depthFactors[0].saltEfficiency,
        '高浓度曲线 saltEfficiency > 低浓度曲线',
        `5%: ${lowConcCurve.depthFactors[0].saltEfficiency}, 30%: ${highConcCurve.depthFactors[0].saltEfficiency}`
    );
}

async function testSnapshotContainsEnergyRatio() {
    console.log('\n========================================================');
    console.log('  测试3: 后端产量快照必须包含能耗比数值');
    console.log('========================================================');

    const snapRes = await post(`${BASE}/api/snapshot`, {
        depth: 80,
        bambooCapacity: 15,
        baseConcentration: 0.18,
        efficiency: 0.90,
        techniqueId: 'single'
    });

    assert(
        typeof snapRes.id === 'number',
        '快照保存返回有效ID',
        `id=${snapRes.id}`
    );
    assert(
        snapRes.success === true,
        '快照保存返回 success=true',
        `success=${snapRes.success}`
    );

    const snapshots = await get(`${BASE}/api/snapshots?limit=1`);
    assert(
        Array.isArray(snapshots) && snapshots.length > 0,
        '快照列表非空',
        `数量=${snapshots.length}`
    );

    const snap = snapshots[0];
    assert(
        snap.hasOwnProperty('energy_consumption'),
        '快照包含 energy_consumption 字段',
        `字段列表: ${Object.keys(snap).join(', ')}`
    );
    assert(
        snap.hasOwnProperty('energy_ratio'),
        '快照包含 energy_ratio 字段',
        `字段列表: ${Object.keys(snap).join(', ')}`
    );
    assert(
        snap.hasOwnProperty('lifting_energy'),
        '快照包含 lifting_energy 字段',
        `字段列表: ${Object.keys(snap).join(', ')}`
    );
    assert(
        snap.hasOwnProperty('evaporation_energy'),
        '快照包含 evaporation_energy 字段',
        `字段列表: ${Object.keys(snap).join(', ')}`
    );
    assert(
        typeof snap.energy_ratio === 'number',
        'energy_ratio 是数值类型',
        `类型=${typeof snap.energy_ratio}, 值=${snap.energy_ratio}`
    );
    assert(
        snap.energy_ratio > 0,
        'energy_ratio 必须为正值',
        `值=${snap.energy_ratio}`
    );

    const expectedRatio = parseFloat((snap.energy_consumption / snap.salt_yield).toFixed(2));
    assert(
        Math.abs(snap.energy_ratio - expectedRatio) < 0.01,
        'energy_ratio = energy_consumption / salt_yield 数值一致',
        `energy_ratio=${snap.energy_ratio}, 计算值=${expectedRatio}, energy_consumption=${snap.energy_consumption}, salt_yield=${snap.salt_yield}`
    );

    assert(
        snap.salt_yield > 0 && snap.energy_consumption > 0,
        '快照中产盐量和能耗均为正值',
        `salt_yield=${snap.salt_yield}, energy_consumption=${snap.energy_consumption}`
    );

    assert(
        snap.lifting_energy > 0 && snap.evaporation_energy > 0,
        '快照中提升能耗和蒸发能耗均为正值',
        `lifting_energy=${snap.lifting_energy}, evaporation_energy=${snap.evaporation_energy}`
    );

    assert(
        Math.abs(snap.lifting_energy + snap.evaporation_energy - snap.energy_consumption) < 0.1,
        '提升能耗 + 蒸发能耗 = 总能耗',
        `lift=${snap.lifting_energy} + evap=${snap.evaporation_energy} = ${snap.lifting_energy + snap.evaporation_energy}, total=${snap.energy_consumption}`
    );

    console.log('\n  --- /api/calculate 响应也包含 energyRatio ---');
    const calcRes2 = await post(`${BASE}/api/calculate`, {
        depth: 60, bambooCapacity: 12, baseConcentration: 0.12, efficiency: 0.80, techniqueId: 'single'
    });
    assert(
        calcRes2.hasOwnProperty('energyRatio'),
        '/api/calculate 响应包含 energyRatio 字段',
        `字段列表: ${Object.keys(calcRes2).join(', ')}`
    );
    assert(
        typeof calcRes2.energyRatio === 'number' && calcRes2.energyRatio > 0,
        'energyRatio 为正值数值',
        `值=${calcRes2.energyRatio}`
    );

    console.log('\n  --- 多组数据快照完整性验证 ---');
    const testCases = [
        { depth: 30, bambooCapacity: 5, baseConcentration: 0.10, efficiency: 0.85, techniqueId: 'single' },
        { depth: 100, bambooCapacity: 20, baseConcentration: 0.20, efficiency: 0.90, techniqueId: 'cattle' },
        { depth: 150, bambooCapacity: 30, baseConcentration: 0.05, efficiency: 0.50, techniqueId: 'waterwheel' },
    ];
    for (const tc of testCases) {
        await post(`${BASE}/api/snapshot`, tc);
    }

    const allSnaps = await get(`${BASE}/api/snapshots?limit=10`);
    for (let i = 0; i < allSnaps.length; i++) {
        const s = allSnaps[i];
        assert(
            s.hasOwnProperty('energy_ratio') && typeof s.energy_ratio === 'number',
            `快照#${i + 1} 包含有效 energy_ratio`,
            `energy_ratio=${s.energy_ratio}, depth=${s.depth}, salt_yield=${s.salt_yield}`
        );
        assert(
            s.hasOwnProperty('energy_consumption') && typeof s.energy_consumption === 'number',
            `快照#${i + 1} 包含有效 energy_consumption`,
            `energy_consumption=${s.energy_consumption}`
        );
        assert(
            s.hasOwnProperty('base_concentration') && typeof s.base_concentration === 'number',
            `快照#${i + 1} 包含浓度关联 base_concentration`,
            `base_concentration=${s.base_concentration}`
        );
    }
}

async function testDatabaseAPIs() {
    console.log('\n========================================================');
    console.log('  测试5: 数据库API - 井型/工艺/深度曲线/工艺矩阵');
    console.log('========================================================');

    const wellTypes = await get(`${BASE}/api/well-types`);
    assert(
        Array.isArray(wellTypes) && wellTypes.length >= 4,
        '井型API返回至少4种井型',
        `数量=${wellTypes.length}, 井型=${wellTypes.map(w => w.name).join(', ')}`
    );
    const requiredWellFields = ['id', 'name', 'depth', 'base_concentration', 'description'];
    for (const field of requiredWellFields) {
        assert(
            wellTypes[0].hasOwnProperty(field),
            `井型数据包含 ${field} 字段`,
            `字段列表: ${Object.keys(wellTypes[0]).join(', ')}`
        );
    }
    assert(
        wellTypes[0].depth > 0 && wellTypes[0].base_concentration > 0,
        '井型数据为有效数值',
        `depth=${wellTypes[0].depth}, conc=${wellTypes[0].base_concentration}`
    );

    const techniques = await get(`${BASE}/api/techniques`);
    assert(
        Array.isArray(techniques) && techniques.length >= 4,
        '工艺API返回至少4种工艺',
        `数量=${techniques.length}, 工艺=${techniques.map(t => t.name).join(', ')}`
    );
    const requiredTechFields = ['id', 'name', 'efficiency_multiplier', 'energy_multiplier', 'description'];
    for (const field of requiredTechFields) {
        assert(
            techniques[0].hasOwnProperty(field),
            `工艺数据包含 ${field} 字段`,
            `字段列表: ${Object.keys(techniques[0]).join(', ')}`
        );
    }

    const depthCurve = await get(`${BASE}/api/depth-yield-curve?bambooCapacity=10&baseConcentration=0.15&efficiency=0.85&techniqueId=single`);
    assert(
        depthCurve.techniqueId === 'single',
        '深度曲线API返回正确的工艺ID',
        `techniqueId=${depthCurve.techniqueId}`
    );
    assert(
        Array.isArray(depthCurve.data) && depthCurve.data.length > 0,
        '深度曲线API返回数据数组',
        `数据点数量=${depthCurve.data.length}`
    );
    const firstPoint = depthCurve.data[0];
    const lastPoint = depthCurve.data[depthCurve.data.length - 1];
    assert(
        firstPoint.depth === 10 && lastPoint.depth === 150,
        '深度曲线范围 10m → 150m',
        `首=${firstPoint.depth}m, 末=${lastPoint.depth}m`
    );
    assert(
        lastPoint.saltYield > firstPoint.saltYield,
        '深度越深产盐量越高',
        `10m: ${firstPoint.saltYield}kg, 150m: ${lastPoint.saltYield}kg`
    );
    assert(
        lastPoint.energyConsumption > firstPoint.energyConsumption,
        '深度越深能耗越高',
        `10m: ${firstPoint.energyConsumption}kJ, 150m: ${lastPoint.energyConsumption}kJ`
    );

    const techniqueComparison = await get(`${BASE}/api/technique-comparison`);
    assert(
        Array.isArray(techniqueComparison) && techniqueComparison.length >= 4,
        '工艺对比API返回数据',
        `数量=${techniqueComparison.length}`
    );
    assert(
        techniqueComparison[0].hasOwnProperty('productivity_index'),
        '工艺对比包含 productivity_index 性价比指标',
        `字段列表: ${Object.keys(techniqueComparison[0]).join(', ')}`
    );

    const matrix = await get(`${BASE}/api/well-technique-matrix`);
    assert(
        Array.isArray(matrix) && matrix.length >= 16,
        '工艺矩阵API返回所有井型×工艺组合(4×4=16)',
        `实际数量=${matrix.length}`
    );
    const matrixRow = matrix[0];
    const requiredMatrixFields = ['wellTypeId', 'wellTypeName', 'techniqueId', 'techniqueName', 'depth', 'concentration', 'saltYield', 'energyConsumption', 'energyRatio', 'score'];
    for (const field of requiredMatrixFields) {
        assert(
            matrixRow.hasOwnProperty(field),
            `工艺矩阵包含 ${field} 字段`,
            `字段列表: ${Object.keys(matrixRow).join(', ')}`
        );
    }
    assert(
        typeof matrixRow.score === 'number' && matrixRow.score > 0,
        '工艺矩阵的性价比 score 为正值',
        `score=${matrixRow.score}`
    );

    const scores = matrix.map(m => m.score);
    const maxScore = Math.max(...scores);
    const bestCombination = matrix.find(m => m.score === maxScore);
    assert(
        bestCombination.wellTypeName && bestCombination.techniqueName,
        '可以识别最优井型+工艺组合',
        `最优组合: ${bestCombination.wellTypeName} + ${bestCombination.techniqueName}, score=${maxScore.toFixed(3)}`
    );

    const cattleTech = techniques.find(t => t.id === 'cattle');
    const waterwheelTech = techniques.find(t => t.id === 'waterwheel');
    assert(
        cattleTech.efficiency_multiplier > 1,
        '牛力绞车效率 > 1',
        `效率倍数=${cattleTech.efficiency_multiplier}`
    );
    assert(
        waterwheelTech.energy_multiplier < 0.5,
        '水力汲卤最节能 (能耗倍数 < 0.5)',
        `能耗倍数=${waterwheelTech.energy_multiplier}`
    );

    const params = await get(`${BASE}/api/parameters`);
    assert(
        params.well_depth && params.brine_concentration,
        '参数API返回默认参数',
        `well_depth=${params.well_depth}, concentration=${params.brine_concentration}`
    );
}

async function runAllTests() {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║  古代盐井汲卤模拟 — 工程化落地验证测试                   ║');
    console.log('╚════════════════════════════════════════════════════════╝');

    try {
        await testFrameworkInfo();
        await testConcentrationAffectsSaltYield();
        await testDepthAffectsEnergyConsumption();
        await testSnapshotContainsEnergyRatio();
        await testConcentrationCurveAPI();
        await testDatabaseAPIs();
    } catch (err) {
        console.error('\n💥 测试执行异常:', err.message);
    }

    console.log('\n════════════════════════════════════════════════════════');
    console.log(`  总计: ${totalTests}  通过: ${passedTests}  失败: ${failedTests}`);
    console.log('════════════════════════════════════════════════════════');

    if (failures.length > 0) {
        console.log('\n┌─────────── 失败用例明细 ───────────┐');
        for (const f of failures) {
            console.log(`│ ❌ ${f.testName}`);
            console.log(`│    原因: ${f.detail}`);
        }
        console.log('└──────────────────────────────────────┘');
    } else {
        console.log('\n  🎉 全部测试通过！三个Bug修复均已验证。');
    }

    process.exit(failedTests > 0 ? 1 : 0);
}

runAllTests();

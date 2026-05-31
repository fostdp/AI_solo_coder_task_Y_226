const express = require('express');
const path = require('path');
const cors = require('cors');
const config = require('./config');
const SaltWellDatabase = require('./db');
const AncientSaltProductionFramework = require('./salt-model');

const app = express();
const db = new SaltWellDatabase(config.database.path);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/framework', (req, res) => {
    res.json({
        version: AncientSaltProductionFramework.version,
        constants: AncientSaltProductionFramework.constants
    });
});

app.get('/api/well-types', (req, res) => {
    try {
        const wellTypes = db.getWellTypes();
        res.json(wellTypes);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/techniques', (req, res) => {
    try {
        const techniques = db.getTechniques();
        res.json(techniques);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/technique-comparison', (req, res) => {
    try {
        const comparison = db.getTechniqueComparison();
        res.json(comparison);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/depth-yield-curve', (req, res) => {
    try {
        const { bambooCapacity = 10, baseConcentration = 0.15, efficiency = 0.85, techniqueId = 'single' } = req.query;
        
        const techniques = db.getTechniques();
        const technique = techniques.find(t => t.id === techniqueId) || techniques[0];
        
        const curveData = [];
        const effMultiplier = technique.efficiency_multiplier;
        const energyMultiplier = technique.energy_multiplier;
        
        for (let depth = 10; depth <= 150; depth += 5) {
            const result = AncientSaltProductionFramework.calculateFullProduction({
                depth,
                bambooCapacity: parseFloat(bambooCapacity),
                baseConcentration: parseFloat(baseConcentration),
                efficiency: parseFloat(efficiency) * effMultiplier
            });
            
            curveData.push({
                depth,
                saltYield: result.saltYield,
                energyConsumption: result.energyConsumption * energyMultiplier,
                energyRatio: result.energyRatio * energyMultiplier,
                brineVolume: result.brineVolume
            });
        }
        
        res.json({
            technique: technique.name,
            techniqueId: technique.id,
            params: { bambooCapacity, baseConcentration, efficiency },
            data: curveData
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/well-technique-matrix', (req, res) => {
    try {
        const wellTypes = db.getWellTypes();
        const techniques = db.getTechniques();
        
        const matrix = [];
        for (const well of wellTypes) {
            for (const tech of techniques) {
                const result = AncientSaltProductionFramework.calculateFullProduction({
                    depth: well.depth,
                    bambooCapacity: 10,
                    baseConcentration: well.base_concentration,
                    efficiency: 0.85 * tech.efficiency_multiplier
                });
                
                matrix.push({
                    wellTypeId: well.id,
                    wellTypeName: well.name,
                    techniqueId: tech.id,
                    techniqueName: tech.name,
                    depth: well.depth,
                    concentration: well.base_concentration,
                    saltYield: result.saltYield,
                    energyConsumption: result.energyConsumption * tech.energy_multiplier,
                    energyRatio: (result.energyConsumption * tech.energy_multiplier) / result.saltYield,
                    score: result.saltYield / (result.energyConsumption * tech.energy_multiplier)
                });
            }
        }
        
        res.json(matrix);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/calculate', (req, res) => {
    try {
        const { depth, bambooCapacity, baseConcentration, efficiency, techniqueId } = req.body;
        
        let effMult = 1, energyMult = 1;
        if (techniqueId) {
            const techniques = db.getTechniques();
            const tech = techniques.find(t => t.id === techniqueId);
            if (tech) {
                effMult = tech.efficiency_multiplier;
                energyMult = tech.energy_multiplier;
            }
        }
        
        const result = AncientSaltProductionFramework.calculateFullProduction({
            depth,
            bambooCapacity,
            baseConcentration,
            efficiency: efficiency * effMult
        });
        
        result.energyConsumption = parseFloat((result.energyConsumption * energyMult).toFixed(2));
        result.energyRatio = parseFloat((result.energyConsumption / result.saltYield).toFixed(2));
        if (result.energyModel) {
            result.energyModel.totalEnergy = result.energyConsumption;
        }
        
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/concentration-curve/:concentration', (req, res) => {
    try {
        const concentration = parseFloat(req.params.concentration) / 100;
        const curve = AncientSaltProductionFramework.getConcentrationCurve(concentration);
        res.json(curve);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/concentration-curve/:concentration', (req, res) => {
    try {
        const concentration = parseFloat(req.params.concentration) / 100;
        const curve = AncientSaltProductionFramework.saveConcentrationCurve(concentration);
        res.json(curve);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/snapshot', (req, res) => {
    try {
        const { depth, bambooCapacity, baseConcentration, efficiency, techniqueId } = req.body;
        
        let effMult = 1, energyMult = 1;
        if (techniqueId) {
            const techniques = db.getTechniques();
            const tech = techniques.find(t => t.id === techniqueId);
            if (tech) {
                effMult = tech.efficiency_multiplier;
                energyMult = tech.energy_multiplier;
            }
        }
        
        const result = AncientSaltProductionFramework.calculateFullProduction({
            depth,
            bambooCapacity,
            baseConcentration,
            efficiency: efficiency * effMult
        });
        
        const energyConsumption = parseFloat((result.energyConsumption * energyMult).toFixed(2));
        const energyRatio = parseFloat((energyConsumption / result.saltYield).toFixed(2));
        
        const snapshotId = db.insertSnapshot({
            framework_version: result.frameworkVersion,
            depth,
            bamboo_capacity: bambooCapacity,
            base_concentration: baseConcentration,
            efficiency,
            brine_volume: result.brineVolume,
            actual_concentration: result.concentration,
            salt_yield: result.saltYield,
            lifting_energy: result.energyModel.liftingEnergy,
            evaporation_energy: result.energyModel.evaporationEnergy,
            energy_consumption: energyConsumption,
            energy_ratio: energyRatio
        });
        
        AncientSaltProductionFramework.saveConcentrationCurve(baseConcentration);
        
        res.json({ id: snapshotId, success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/snapshots', (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const snapshots = db.getSnapshots(limit);
        res.json(snapshots);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/production-record', (req, res) => {
    try {
        const recordId = db.insertProductionRecord(req.body);
        res.json({ id: recordId, success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/production-records', (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 50;
        const records = db.getProductionRecords(limit);
        res.json(records);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/energy-breakdown', (req, res) => {
    try {
        const { depth = 50, bambooCapacity = 10, baseConcentration = 0.15, efficiency = 0.85, techniqueId = 'single' } = req.query;
        
        let energyMult = 1;
        if (techniqueId) {
            const techniques = db.getTechniques();
            const tech = techniques.find(t => t.id === techniqueId);
            if (tech) energyMult = tech.energy_multiplier;
        }
        
        const result = AncientSaltProductionFramework.calculateFullProduction({
            depth: parseFloat(depth),
            bambooCapacity: parseFloat(bambooCapacity),
            baseConcentration: parseFloat(baseConcentration),
            efficiency: parseFloat(efficiency)
        });
        
        const breakdown = AncientSaltProductionFramework.getEnergyBreakdownForDisplay(result);
        Object.keys(breakdown).forEach(key => {
            breakdown[key] = parseFloat((breakdown[key] * energyMult).toFixed(2));
        });
        
        res.json(breakdown);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/parameters', (req, res) => {
    res.json(config.defaultParams);
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const server = app.listen(config.server.port, () => {
    console.log(`\n========================================`);
    console.log(`  古代盐井汲卤模拟系统 - 工程化版`);
    console.log(`  古代盐业框架 v${AncientSaltProductionFramework.version}`);
    console.log(`  数据库: SQLite (${config.database.path})`);
    console.log(`  服务器运行在 http://${config.server.host}:${config.server.port}`);
    console.log(`========================================\n`);
});

process.on('SIGINT', () => {
    console.log('\n正在关闭数据库连接...');
    db.close();
    server.close(() => {
        console.log('服务器已关闭');
        process.exit(0);
    });
});

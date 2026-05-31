const fs = require('fs');
const path = require('path');

const CONCENTRATION_CURVE_FILE = path.join(__dirname, 'data', 'concentration_curves.json');

const PHYSICAL_CONSTANTS = {
    g: 9.8,
    brineDensity: 1.2,
    ropeWeightPerMeter: 0.15,
    frictionCoefficient: 0.02,
    evaporationBaseEnergy: 0.8,
    minEvaporationRatio: 0.3,
};

const FRAMEWORK_VERSION = '1.0.0';

function round2(v) { return parseFloat(v.toFixed(2)); }
function round4(v) { return parseFloat(v.toFixed(4)); }

const AncientSaltProductionFramework = {
    version: FRAMEWORK_VERSION,

    constants: { ...PHYSICAL_CONSTANTS },

    getConcentrationCurve(baseConcentration) {
        const curves = this._loadCurves();
        const key = (baseConcentration * 100).toFixed(0) + '%';
        return curves[key] || this._generateCurve(baseConcentration);
    },

    _loadCurves() {
        try {
            if (fs.existsSync(CONCENTRATION_CURVE_FILE)) {
                return JSON.parse(fs.readFileSync(CONCENTRATION_CURVE_FILE, 'utf8'));
            }
        } catch (e) { /* ignore */ }
        return {};
    },

    _generateCurve(baseConcentration) {
        const depthFactors = [];
        for (let d = 10; d <= 150; d += 10) {
            const depthFactor = Math.min(d / 50, 2);
            const actualConc = baseConcentration * (1 + depthFactor * 0.1);
            const saltEfficiency = 1 - Math.exp(-actualConc * 3);
            const evapEnergy = PHYSICAL_CONSTANTS.evaporationBaseEnergy / Math.max(PHYSICAL_CONSTANTS.minEvaporationRatio, actualConc);
            depthFactors.push({
                depth: d,
                actualConcentration: round4(actualConc),
                saltEfficiency: round4(saltEfficiency),
                evaporationEnergy: round2(evapEnergy)
            });
        }
        return { baseConcentration: round4(baseConcentration), depthFactors };
    },

    saveConcentrationCurve(baseConcentration) {
        const curves = this._loadCurves();
        const key = (baseConcentration * 100).toFixed(0) + '%';
        curves[key] = this._generateCurve(baseConcentration);
        try {
            if (!fs.existsSync(path.dirname(CONCENTRATION_CURVE_FILE))) {
                fs.mkdirSync(path.dirname(CONCENTRATION_CURVE_FILE), { recursive: true });
            }
            fs.writeFileSync(CONCENTRATION_CURVE_FILE, JSON.stringify(curves, null, 2));
        } catch (e) { /* ignore */ }
        return curves[key];
    },

    liftingMechanicsModel({ depth, bambooCapacity, efficiency }) {
        const brineVolume = bambooCapacity * efficiency;
        return {
            brineVolume: round2(brineVolume),
            bambooCapacity,
            efficiency,
            depth
        };
    },

    evaporationCrystallizationModel({ brineVolume, baseConcentration, depth }) {
        const depthFactor = Math.min(depth / 50, 2);
        const actualConcentration = baseConcentration * (1 + depthFactor * 0.1);
        const crystallizationEfficiency = 1 - Math.exp(-actualConcentration * 3);
        const saltYield = brineVolume * actualConcentration * crystallizationEfficiency;
        const evaporationEnergy = PHYSICAL_CONSTANTS.evaporationBaseEnergy / Math.max(PHYSICAL_CONSTANTS.minEvaporationRatio, actualConcentration);
        const totalEvaporationEnergy = evaporationEnergy * (1 - Math.exp(-saltYield / 5));

        return {
            actualConcentration: round4(actualConcentration),
            crystallizationEfficiency: round4(crystallizationEfficiency),
            saltYield: round2(saltYield),
            evaporationEnergyRequired: round2(totalEvaporationEnergy),
            depthFactor: round2(depthFactor)
        };
    },

    energyConsumptionModel({ brineVolume, depth, saltYield, evaporationEnergyRequired }) {
        const { g, brineDensity, ropeWeightPerMeter, frictionCoefficient } = PHYSICAL_CONSTANTS;
        const brineMass = brineVolume * brineDensity;

        const potentialEnergy = brineMass * g * depth;
        const ropeEnergy = ropeWeightPerMeter * depth * g * depth / 2;
        const frictionEnergy = frictionCoefficient * depth * brineMass * g * depth;
        const liftingEnergy = (potentialEnergy + ropeEnergy + frictionEnergy) / 1000;

        const evaporationEnergy = evaporationEnergyRequired;

        const totalEnergy = liftingEnergy + evaporationEnergy;
        const energyRatio = saltYield > 0 ? totalEnergy / saltYield : 0;

        return {
            liftingEnergy: round2(liftingEnergy),
            evaporationEnergy: round2(evaporationEnergy),
            totalEnergy: round2(totalEnergy),
            energyRatio: round2(energyRatio),
            breakdown: {
                potentialEnergy: round2(potentialEnergy / 1000),
                ropeEnergy: round2(ropeEnergy / 1000),
                frictionEnergy: round2(frictionEnergy / 1000),
                evaporationEnergy: round2(evaporationEnergy)
            }
        };
    },

    calculateFullProduction({ depth, bambooCapacity, baseConcentration, efficiency }) {
        const lifting = this.liftingMechanicsModel({ depth, bambooCapacity, efficiency });
        const crystallization = this.evaporationCrystallizationModel({
            brineVolume: lifting.brineVolume,
            baseConcentration,
            depth
        });
        const energy = this.energyConsumptionModel({
            brineVolume: lifting.brineVolume,
            depth,
            saltYield: crystallization.saltYield,
            evaporationEnergyRequired: crystallization.evaporationEnergyRequired
        });

        return {
            frameworkVersion: this.version,
            liftingMechanics: lifting,
            evaporationCrystallization: crystallization,
            energyModel: energy,
            brineVolume: lifting.brineVolume,
            concentration: crystallization.actualConcentration,
            saltYield: crystallization.saltYield,
            energyConsumption: energy.totalEnergy,
            energyRatio: energy.energyRatio
        };
    },

    createSnapshot({ depth, bambooCapacity, baseConcentration, efficiency, result }) {
        return {
            id: Date.now(),
            frameworkVersion: this.version,
            depth,
            bamboo_capacity: bambooCapacity,
            base_concentration: round4(baseConcentration),
            efficiency: round4(efficiency),
            brine_volume: result.brineVolume,
            actual_concentration: result.concentration,
            salt_yield: result.saltYield,
            lifting_energy: result.energyConsumption.liftingEnergy,
            evaporation_energy: result.energyConsumption.evaporationEnergy,
            energy_consumption: result.energyConsumption,
            energy_ratio: result.energyRatio,
            timestamp: new Date().toISOString()
        };
    },

    getEnergyBreakdownForDisplay(result) {
        const breakdown = result.energyModel.breakdown;
        return {
            '势能提升': breakdown.potentialEnergy,
            '绳索自重': breakdown.ropeEnergy,
            '井壁摩擦': breakdown.frictionEnergy,
            '蒸发结晶': breakdown.evaporationEnergy
        };
    }
};

module.exports = AncientSaltProductionFramework;

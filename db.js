const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const config = require('./config');

class SaltWellDatabase {
    constructor(dbPath) {
        const dataDir = path.dirname(dbPath);
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }
        this.db = new Database(dbPath);
        this.initTables();
        this.seedInitialData();
    }

    initTables() {
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS well_types (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                depth INTEGER NOT NULL,
                base_concentration REAL NOT NULL,
                description TEXT
            );

            CREATE TABLE IF NOT EXISTS techniques (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                efficiency_multiplier REAL NOT NULL,
                energy_multiplier REAL NOT NULL,
                description TEXT
            );

            CREATE TABLE IF NOT EXISTS production_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                well_type_id TEXT,
                technique_id TEXT,
                depth INTEGER,
                bamboo_capacity INTEGER,
                base_concentration REAL,
                efficiency REAL,
                brine_volume REAL,
                actual_concentration REAL,
                salt_yield REAL,
                lifting_energy REAL,
                evaporation_energy REAL,
                energy_consumption REAL,
                energy_ratio REAL,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (well_type_id) REFERENCES well_types(id),
                FOREIGN KEY (technique_id) REFERENCES techniques(id)
            );

            CREATE TABLE IF NOT EXISTS snapshots (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                framework_version TEXT,
                depth INTEGER,
                bamboo_capacity INTEGER,
                base_concentration REAL,
                efficiency REAL,
                brine_volume REAL,
                actual_concentration REAL,
                salt_yield REAL,
                lifting_energy REAL,
                evaporation_energy REAL,
                energy_consumption REAL,
                energy_ratio REAL,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
            );

            CREATE INDEX IF NOT EXISTS idx_production_timestamp ON production_records(timestamp);
            CREATE INDEX IF NOT EXISTS idx_snapshots_timestamp ON snapshots(timestamp);
        `);
    }

    seedInitialData() {
        const wellCount = this.db.prepare('SELECT COUNT(*) as count FROM well_types').get().count;
        if (wellCount === 0) {
            const insertWell = this.db.prepare(
                'INSERT INTO well_types (id, name, depth, base_concentration, description) VALUES (?, ?, ?, ?, ?)'
            );
            config.wellTypes.forEach(w => {
                insertWell.run(w.id, w.name, w.depth, w.base_concentration, w.description);
            });
        }

        const techCount = this.db.prepare('SELECT COUNT(*) as count FROM techniques').get().count;
        if (techCount === 0) {
            const insertTech = this.db.prepare(
                'INSERT INTO techniques (id, name, efficiency_multiplier, energy_multiplier, description) VALUES (?, ?, ?, ?, ?)'
            );
            config.techniques.forEach(t => {
                insertTech.run(t.id, t.name, t.efficiency_multiplier, t.energy_multiplier, t.description);
            });
        }
    }

    getWellTypes() {
        return this.db.prepare('SELECT * FROM well_types').all();
    }

    getTechniques() {
        return this.db.prepare('SELECT * FROM techniques').all();
    }

    insertSnapshot(data) {
        const stmt = this.db.prepare(`
            INSERT INTO snapshots (
                framework_version, depth, bamboo_capacity, base_concentration, efficiency,
                brine_volume, actual_concentration, salt_yield, lifting_energy,
                evaporation_energy, energy_consumption, energy_ratio
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const result = stmt.run(
            data.framework_version, data.depth, data.bamboo_capacity,
            data.base_concentration, data.efficiency, data.brine_volume,
            data.actual_concentration, data.salt_yield, data.lifting_energy,
            data.evaporation_energy, data.energy_consumption, data.energy_ratio
        );
        return result.lastInsertRowid;
    }

    getSnapshots(limit = 20) {
        return this.db.prepare('SELECT * FROM snapshots ORDER BY timestamp DESC LIMIT ?').all(limit);
    }

    insertProductionRecord(data) {
        const stmt = this.db.prepare(`
            INSERT INTO production_records (
                well_type_id, technique_id, depth, bamboo_capacity, base_concentration,
                efficiency, brine_volume, actual_concentration, salt_yield,
                lifting_energy, evaporation_energy, energy_consumption, energy_ratio
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const result = stmt.run(
            data.well_type_id, data.technique_id, data.depth, data.bamboo_capacity,
            data.base_concentration, data.efficiency, data.brine_volume,
            data.actual_concentration, data.salt_yield, data.lifting_energy,
            data.evaporation_energy, data.energy_consumption, data.energy_ratio
        );
        return result.lastInsertRowid;
    }

    getProductionRecords(limit = 50) {
        return this.db.prepare(`
            SELECT pr.*, wt.name as well_name, t.name as technique_name
            FROM production_records pr
            LEFT JOIN well_types wt ON pr.well_type_id = wt.id
            LEFT JOIN techniques t ON pr.technique_id = t.id
            ORDER BY pr.timestamp DESC LIMIT ?
        `).all(limit);
    }

    getDepthYieldCurve(params) {
        const { bambooCapacity = 10, baseConcentration = 0.15, efficiency = 0.85, techniqueId = 'single' } = params;
        const technique = this.db.prepare('SELECT * FROM techniques WHERE id = ?').get(techniqueId) || { efficiency_multiplier: 1, energy_multiplier: 1 };
        
        const depths = [];
        for (let d = 10; d <= 150; d += 10) {
            depths.push(d);
        }
        return { depths, technique };
    }

    getTechniqueComparison(params) {
        const techniques = this.getTechniques();
        return techniques.map(t => ({
            ...t,
            effective_efficiency: t.efficiency_multiplier,
            effective_energy: t.energy_multiplier,
            productivity_index: t.efficiency_multiplier / t.energy_multiplier
        }));
    }

    close() {
        this.db.close();
    }
}

module.exports = SaltWellDatabase;

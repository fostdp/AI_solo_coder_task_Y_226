const path = require('path');

module.exports = {
    server: {
        port: process.env.PORT || 8080,
        host: process.env.HOST || 'localhost'
    },
    database: {
        path: path.join(__dirname, 'data', 'salt-well.db')
    },
    defaultParams: {
        well_depth: 100,
        brine_concentration: 0.15,
        extraction_efficiency: 0.85,
        bamboo_capacity: 10
    },
    wellTypes: [
        { id: 'shallow', name: '浅井', depth: 30, base_concentration: 0.08, description: '地表浅层卤水，浓度较低但开采容易' },
        { id: 'medium', name: '中深井', depth: 80, base_concentration: 0.15, description: '中等深度，产量稳定' },
        { id: 'deep', name: '深井', depth: 150, base_concentration: 0.25, description: '深层卤水浓度高，但开采成本高' },
        { id: 'yanjing', name: '自贡盐井', depth: 120, base_concentration: 0.20, description: '四川自贡传统盐井，工艺成熟' }
    ],
    techniques: [
        { id: 'single', name: '单筒汲卤', efficiency_multiplier: 1.0, energy_multiplier: 1.0, description: '单竹筒提升，基础工艺' },
        { id: 'double', name: '双筒交替', efficiency_multiplier: 1.3, energy_multiplier: 1.1, description: '双筒交替提升，效率更高' },
        { id: 'cattle', name: '牛力绞车', efficiency_multiplier: 1.5, energy_multiplier: 0.7, description: '以牛力代替人力，大幅节能' },
        { id: 'waterwheel', name: '水力汲卤', efficiency_multiplier: 2.0, energy_multiplier: 0.3, description: '利用水力驱动，最节能但需水源' }
    ]
};

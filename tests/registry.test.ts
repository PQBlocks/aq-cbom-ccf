import { test, describe } from 'node:test';
import assert from 'node:assert';
import { loadRegistry } from "../src/registry.ts";
import { buildLevelMapping, CCF_LEVELS } from "../src/registry.ts";

describe('registry — version-pinned field registry', () => {
    test('has exactly 50 property definitions', () => {
        const registry = loadRegistry();
        assert.strictEqual(registry.properties.length, 50);
    });

    test('every entry has a name starting with appliedquantum:', () => {
        const registry = loadRegistry();
        for (const prop of registry.properties) {
            assert.ok(prop.name.startsWith('appliedquantum:'), `${prop.name} does not start with appliedquantum:`);
        }
    });

    test('every entry has a dataType', () => {
        const registry = loadRegistry();
        for (const prop of registry.properties) {
            assert.ok(prop.dataType, `${prop.name} is missing dataType`);
        }
    });

    test('every entry has an optional enum', () => {
        const registry = loadRegistry();
        for (const prop of registry.properties) {
            assert.ok(typeof prop.enum === 'undefined' || Array.isArray(prop.enum), `${prop.name} has invalid enum`);
        }
    });

    test('every entry has layers array', () => {
        const registry = loadRegistry();
        for (const prop of registry.properties) {
            assert.ok(Array.isArray(prop.layers) && prop.layers.length > 0, `${prop.name} has missing or empty layers`);
        }
    });

    test('every entry has ccfLevels array with valid levels', () => {
        const registry = loadRegistry();
        const validLevels = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'];
        for (const prop of registry.properties) {
            assert.ok(Array.isArray(prop.ccfLevels), `${prop.name} has invalid ccfLevels`);
            assert.ok(prop.ccfLevels.every((lvl) => validLevels.includes(lvl)), `${prop.name} has unexpected ccfLevel ${prop.ccfLevels}`);
        }
    });
});
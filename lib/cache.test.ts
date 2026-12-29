import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';

import * as dldr from './cache.ts';

test('api', () => {
	assert.ok(dldr.load instanceof Function);
	assert.ok(dldr.factory instanceof Function);
});

test('should work with default cache', async () => {
	const loader = mock.fn((keys: string[]) => Promise.resolve(keys));

	// note for tests, we do pollute the global cache

	const items = await Promise.all([
		dldr.load(loader, undefined, 'a'),
		dldr.load(loader, undefined, 'b'),
		dldr.load(loader, undefined, 'c'),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(items[0], 'a');
	assert.deepEqual(items[1], 'b');
	assert.deepEqual(items[2], 'c');
});

test('should evict a cached promise on synchronous throws', { timeout: 1000 }, async () => {
	const cache = new Map<string, Promise<string>>();
	let attempts = 0;
	const loader = (keys: string[]) => {
		if (++attempts === 1) throw new Error('first attempt');
		return Promise.resolve(keys);
	};

	await assert.rejects(dldr.load(loader, cache, 'a'), /first attempt/);
	assert.equal(cache.size, 0);
	assert.equal(await dldr.load(loader, cache, 'a'), 'a');
	assert.equal(attempts, 2);
});

test('should work for passed tests', async () => {
	const loader = mock.fn((keys: string[]) => Promise.resolve(keys));

	const cache = new Map();

	const items = await Promise.all([
		dldr.load(loader, cache, 'a'),
		dldr.load(loader, cache, 'b'),
		dldr.load(loader, cache, 'c'),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(items[0], 'a');
	assert.deepEqual(items[1], 'b');
	assert.deepEqual(items[2], 'c');
	assert.deepEqual(cache.size, 3);
});

test('should return cached', async () => {
	const loader = mock.fn((keys: string[]) => Promise.resolve(keys));

	const cache = new Map();

	const items = await Promise.all([
		dldr.load(loader, cache, 'a'),
		dldr.load(loader, cache, 'b'),
		dldr.load(loader, cache, 'c'),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(items[0], 'a');
	assert.deepEqual(items[1], 'b');
	assert.deepEqual(items[2], 'c');

	const item = await dldr.load(loader, cache, 'a');

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(item, 'a');
	assert.deepEqual(cache.size, 3);
});

test('on error should remove from cache', async () => {
	const loader = mock.fn(async (_keys: string[]) => [new Error('error')]);

	const cache = new Map();

	dldr.load(loader, cache, 'a');
	assert.deepEqual(cache.size, 1);

	await setImmediate();

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(cache.size, 0);
});

test('cache result should be referentially equal', async () => {
	const loader = mock.fn(async (keys: string[]) => keys.map((key) => ({ key })));

	const cache = new Map();

	const a = await dldr.load(loader, cache, 'a');
	const b = await dldr.load(loader, cache, 'a');

	assert.deepEqual(a, { key: 'a' });
	assert(a === b);
	assert.deepEqual(cache.size, 1);
});

test('should use different cache between loaders (default)', async () => {
	const loaderA = mock.fn(async (keys: string[]) => keys);
	const loaderB = mock.fn(async (keys: string[]) => keys);

	let item = await dldr.load(loaderA, undefined, 'a');

	assert.deepEqual(loaderA.mock.callCount(), 1);
	assert.deepEqual(loaderB.mock.callCount(), 0);
	assert.deepEqual(item, 'a');

	item = await dldr.load(loaderA, undefined, 'a');

	assert.deepEqual(loaderA.mock.callCount(), 1); // cached
	assert.deepEqual(loaderB.mock.callCount(), 0);
	assert.deepEqual(item, 'a');

	item = await dldr.load(loaderB, undefined, 'a');

	assert.deepEqual(loaderA.mock.callCount(), 1);
	assert.deepEqual(loaderB.mock.callCount(), 1); // different loader
	assert.deepEqual(item, 'a');
});

test('should support non string keys', async () => {
	const loader = mock.fn(async (keys: { x: number }[]) => keys);

	const cache = new Map();

	const items = await Promise.all([
		dldr.load(loader, cache, { x: 1 }),
		dldr.load(loader, cache, { x: 2 }),
		dldr.load(loader, cache, { x: 3 }),
		dldr.load(loader, cache, { x: 1 }),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(loader.mock.calls[0].arguments, [[{ x: 1 }, { x: 2 }, { x: 3 }]]);
	assert.deepEqual(items[0], { x: 1 });
	assert.deepEqual(items[1], { x: 2 });
	assert.deepEqual(items[2], { x: 3 });
	assert.deepEqual(items[3], { x: 1 });
	assert.deepEqual(cache.size, 3);
});

test('factory works', async () => {
	const loader = mock.fn((keys: string[]) => Promise.resolve(keys));

	const l = dldr.factory(loader, new Map());

	const items = await Promise.all([l('a'), l('b'), l('c')]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(items[0], 'a');
	assert.deepEqual(items[1], 'b');
	assert.deepEqual(items[2], 'c');
});

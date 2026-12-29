import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';

import * as dldr from './mod.ts';

function safeThrow<T>(promise: Promise<T>) {
	return promise.then(
		(value) => ({ value, error: null }),
		(error) => ({ value: null, error }),
	);
}

function trackPromise<T extends Promise<any>>(promise: T) {
	let resolved = false;
	let rejected = false;

	promise.then(
		() => (resolved = true),
		() => (rejected = true),
	);

	return {
		get resolved() {
			return resolved;
		},
		get rejected() {
			return rejected;
		},
	};
}

test('api', () => {
	assert.ok(dldr.load instanceof Function);
	assert.ok(dldr.factory instanceof Function);
});

test('should work', async () => {
	const loader = mock.fn((keys: string[]) => Promise.resolve(keys));

	const items = await Promise.all([
		dldr.load(loader, 'a'),
		dldr.load(loader, 'b'),
		dldr.load(loader, 'c'),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(items[0], 'a');
	assert.deepEqual(items[1], 'b');
	assert.deepEqual(items[2], 'c');
});

test('shouldnt collect across ticks', async () => {
	const loader = mock.fn(async (keys: string[]) => keys);

	const a = trackPromise(dldr.load(loader, 'a'));
	const b = trackPromise(dldr.load(loader, 'b'));
	const c = trackPromise(dldr.load(loader, 'c'));

	assert.deepEqual(a.resolved, false);
	assert.deepEqual(b.resolved, false);
	assert.deepEqual(c.resolved, false);

	await setImmediate();

	const d = trackPromise(dldr.load(loader, 'd'));

	assert.deepEqual(a.resolved, true);
	assert.deepEqual(b.resolved, true);
	assert.deepEqual(c.resolved, true);
	assert.deepEqual(d.resolved, false);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(loader.mock.calls[0].arguments, [['a', 'b', 'c']]);

	await setImmediate();

	assert.deepEqual(d.resolved, true);
	assert.deepEqual(loader.mock.callCount(), 2);
	assert.deepEqual(loader.mock.calls[1].arguments, [['d']]);
});

test('maintains call arg order', async () => {
	const loader = mock.fn(async (keys: string[]) => keys);

	const prom = Promise.all([
		dldr.load(loader, 'a'),
		dldr.load(loader, 'b'),
		dldr.load(loader, 'c'),
	]);

	await dldr.load(loader, 'c');
	await prom;

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(loader.mock.calls[0].arguments, [['a', 'b', 'c']]);
});

test('new batch once await', async () => {
	const loader = mock.fn(async (keys: string[]) => keys);

	const items = await Promise.all([
		dldr.load(loader, 'a'),
		dldr.load(loader, 'b'),
		dldr.load(loader, 'c'),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(items[0], 'a');
	assert.deepEqual(items[1], 'b');
	assert.deepEqual(items[2], 'c');

	const items2 = await Promise.all([dldr.load(loader, 'd'), dldr.load(loader, 'e')]);

	assert.deepEqual(loader.mock.callCount(), 2);
	assert.deepEqual(loader.mock.calls[1].arguments, [['d', 'e']]);
	assert.deepEqual(items2[0], 'd');
	assert.deepEqual(items2[1], 'e');
});

test('seperate loaders shouldnt mix', async () => {
	const loader1 = mock.fn(async (keys: string[]) => keys);
	const loader2 = mock.fn(async (keys: string[]) => keys);

	const items = await Promise.all([
		dldr.load(loader1, 'a'),
		dldr.load(loader2, 'b'),
		dldr.load(loader1, 'c'),
	]);

	assert.deepEqual(loader1.mock.callCount(), 1);
	assert.deepEqual(loader2.mock.callCount(), 1);
	assert.deepEqual(loader1.mock.calls[0].arguments, [['a', 'c']]);
	assert.deepEqual(loader2.mock.calls[0].arguments, [['b']]);
	assert.deepEqual(items[0], 'a');
	assert.deepEqual(items[1], 'b');
	assert.deepEqual(items[2], 'c');
});

test('should reuse key', async () => {
	const loader = mock.fn(async (keys: string[]) => keys);

	const items = await Promise.all([
		dldr.load(loader, 'a'),
		dldr.load(loader, 'a'),
		dldr.load(loader, 'a'),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(loader.mock.calls[0].arguments, [['a']]);
	assert.deepEqual(items[0], 'a');
	assert.deepEqual(items[1], 'a');
	assert.deepEqual(items[2], 'a');
});

test('should reuse key when not a string key', async () => {
	const loader = mock.fn(async (keys: { x: number }[]) => keys);

	const items = await Promise.all([
		dldr.load(loader, { x: 1 }),
		dldr.load(loader, { x: 1 }),
		dldr.load(loader, { x: 1 }),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(loader.mock.calls[0].arguments, [[{ x: 1 }]]);
	assert.deepEqual(items[0], { x: 1 });
	assert.deepEqual(items[1], { x: 1 });
	assert.deepEqual(items[2], { x: 1 });
});

test('allow using number key type', async () => {
	const loader = mock.fn(async (keys: number[]) => keys);

	const items = await Promise.all([
		dldr.load(loader, 1),
		dldr.load(loader, 2),
		dldr.load(loader, 3),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(loader.mock.calls[0].arguments, [[1, 2, 3]]);
	assert.deepEqual(items[0], 1);
	assert.deepEqual(items[1], 2);
	assert.deepEqual(items[2], 3);
});

test('allow using object key type', async () => {
	const loader = mock.fn(async (keys: { x: number }[]) => keys);

	const items = await Promise.all([
		dldr.load(loader, { x: 1 }),
		dldr.load(loader, { x: 2 }),
		dldr.load(loader, { x: 3 }),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(loader.mock.calls[0].arguments, [[{ x: 1 }, { x: 2 }, { x: 3 }]]);
	assert.deepEqual(items[0], { x: 1 });
	assert.deepEqual(items[1], { x: 2 });
	assert.deepEqual(items[2], { x: 3 });
});

test("errors :: reject all load's promises if loader throws", async () => {
	const loader = mock.fn(async () => {
		throw new Error('error');
	});

	const items = await Promise.all([
		safeThrow(dldr.load(loader, 'a')),
		safeThrow(dldr.load(loader, 'b')),
		safeThrow(dldr.load(loader, 'c')),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(items[0].value, null);
	assert.ok(items[0].error instanceof Error);
	assert.deepEqual(items[1].value, null);
	assert.ok(items[1].error instanceof Error);
	assert.deepEqual(items[2].value, null);
	assert.ok(items[2].error instanceof Error);
});

test('errors :: synchronous throws reject the whole batch', { timeout: 1000 }, async () => {
	const error = new Error('invalid key');
	const loader = mock.fn((keys: string[]) => {
		if (keys.includes('bad')) throw error;
		return Promise.resolve(keys);
	});

	const items = await Promise.all([
		safeThrow(dldr.load(loader, 'a')),
		safeThrow(dldr.load(loader, 'bad')),
	]);

	assert.equal(loader.mock.callCount(), 1);
	assert.equal(items[0].error, error);
	assert.equal(items[1].error, error);
	assert.equal(await dldr.load(loader, 'a'), 'a');
});

test('errors :: throw if values length mismatch', async () => {
	const loader = mock.fn(async (keys: string[]) => keys.slice(0, 1));

	const items = await Promise.all([
		safeThrow(dldr.load(loader, 'a')),
		safeThrow(dldr.load(loader, 'b')),
		safeThrow(dldr.load(loader, 'c')),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(loader.mock.calls[0].arguments, [['a', 'b', 'c']]);
	assert.ok(loader.mock.calls[0].result instanceof Promise);
	assert.deepEqual(await loader.mock.calls[0].result, ['a']);

	assert.ok(items[0].error instanceof TypeError);
	assert.ok(items[1].error instanceof TypeError);
	assert.ok(items[2].error instanceof TypeError);
});

test('errors :: reject load if loader rejects that key', async () => {
	const loader = mock.fn(async (keys: string[]) =>
		keys.map((key) => {
			if (key === 'b') return new Error('error');
			return key;
		}),
	);

	const items = await Promise.all([
		safeThrow(dldr.load(loader, 'a')),
		safeThrow(dldr.load(loader, 'b')),
		safeThrow(dldr.load(loader, 'c')),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(items[0].value, 'a');
	assert.deepEqual(items[0].error, null);
	assert.deepEqual(items[1].value, null);
	assert.ok(items[1].error instanceof Error);
	assert.deepEqual(items[2].value, 'c');
	assert.deepEqual(items[2].error, null);
});

test('errors :: rejects all promises for the same key', async () => {
	const loader = mock.fn(async (keys: string[]) =>
		keys.map((key) => (key === 'a' ? new Error('error') : key)),
	);

	const items = await Promise.all([
		safeThrow(dldr.load(loader, 'a')),
		safeThrow(dldr.load(loader, 'b')),
		safeThrow(dldr.load(loader, 'a')),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.ok(items[0].error instanceof Error);
	assert.deepEqual(items[1].value, 'b');
	assert.deepEqual(items[1].error, null);
	assert.ok(items[2].error instanceof Error);
});

test('errors :: ensure the `.catch` is ran for length mismatch', async () => {
	const loader = mock.fn(async (keys: string[]) => keys.slice(0, 1));
	const e = mock.fn((e) => e);

	const items = await Promise.all([
		dldr.load(loader, 'a').catch(e),
		dldr.load(loader, 'b').catch(e),
		dldr.load(loader, 'c').catch(e),
	]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(loader.mock.calls[0].arguments, [['a', 'b', 'c']]);
	assert.deepEqual(e.mock.callCount(), 3);
	assert.ok(items[0] instanceof TypeError);
});

test('2 loaders nested in a .then chain', async () => {
	const loader = mock.fn(async (keys: string[]) => keys);

	const items = await Promise.all([
		dldr.load(loader, 'a').then(() => dldr.load(loader, 'b')),
		dldr.load(loader, 'c').then(() => dldr.load(loader, 'd')),
	]);

	assert.deepEqual(items, ['b', 'd']);
	assert.deepEqual(loader.mock.callCount(), 2);
	assert.deepEqual(loader.mock.calls[0].arguments, [['a', 'c']]);
	assert.deepEqual(loader.mock.calls[1].arguments, [['b', 'd']]);
});

test('factory works', async () => {
	const loader = mock.fn((keys: string[]) => Promise.resolve(keys));

	const l = dldr.factory(loader);

	const items = await Promise.all([l('a'), l('b'), l('c')]);

	assert.deepEqual(loader.mock.callCount(), 1);
	assert.deepEqual(items[0], 'a');
	assert.deepEqual(items[1], 'b');
	assert.deepEqual(items[2], 'c');
});

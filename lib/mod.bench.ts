import assert from 'node:assert/strict';
import { bench } from '../scripts/bench.ts';
import type { LoadFn } from './mod.ts';

const loader: LoadFn<string, string> = async (keys) => keys;

const scenarios: Record<string, () => unknown> = {
	single() {
		return ['a'];
	},

	unique() {
		return ['a', 'b', 'c', 'd'];
	},

	duplicates() {
		return ['a', 'b', 'c', 'a', 'b', 'c'];
	},

	many() {
		return Array.from({ length: 256 }, (_, i) => 'key_' + i);
	},
};

const candidates: Record<
	string,
	{
		lib: () => Promise<any>;
		run: (mod: any, keys: string[], batch: LoadFn<string>) => Promise<unknown[]>;
		dedupe?: boolean;
	}
> = {
	dldr: {
		lib: () => import('./mod.ts'),
		run: (m, keys, batch) => Promise.all(keys.map((key) => m.load(batch, key))),
	},
	'dldr/cache': {
		lib: () => import('./cache.ts'),
		run(m, keys, batch) {
			const cache = new Map();
			return Promise.all(keys.map((key) => m.load(batch, cache, key)));
		},
	},
	'dataloader (no cache)': {
		lib: () => import('dataloader'),
		dedupe: false,
		run(m, keys, batch) {
			const dl = new m.default(batch, { cache: false });
			return Promise.all(keys.map((key) => dl.load(key)));
		},
	},
	'dataloader (cache)': {
		lib: () => import('dataloader'),
		run(m, keys, batch) {
			const dl = new m.default(batch, { cache: true });
			return Promise.all(keys.map((key) => dl.load(key)));
		},
	},
};

for (const [scenario, value] of Object.entries(scenarios)) {
	for (const [name, candidate] of Object.entries(candidates)) {
		const mod = await candidate.lib();
		const baseline = name === 'dldr';

		const run = candidate.run.bind(0, mod);

		const input = value() as string[];
		const expected = candidate.dedupe === false ? input : [...new Set(input)];
		const batches: string[][] = [];
		const result = (key: string) => 'value:' + key;
		const output = await run(input, async (keys) => {
			batches.push([...keys]);
			return keys.map(result);
		});
		assert.deepEqual(batches, [expected], `${scenario} / ${name}: unexpected batches`);
		assert.deepEqual(output, input.map(result), `${scenario} / ${name}: unexpected output`);

		await bench(name, {
			group: scenario,
			baseline,
			fn: function* () {
				yield {
					0: value,
					bench(input: string[]) {
						return run(input, loader);
					},
				};
			},
		});
	}
}

<div align="left">

<samp>

# dldr [![licenses](https://licenses.dev/b/npm/dldr?style=dark)](https://licenses.dev/npm/dldr)

</samp>

**A tiny utility for batching and caching operations**

<br>
<br>

<sup>

This is free to use software, but if you do like it, consider supporting me ❤️

[![sponsor me](https://badgen.net/badge/icon/sponsor?icon=github&label&color=gray)](https://github.com/sponsors/maraisr)
[![buy me a coffee](https://badgen.net/badge/icon/buymeacoffee?icon=buymeacoffee&label&color=gray)](https://www.buymeacoffee.com/marais)

</sup>

</div>

## ⚙️ Install

```sh
npm add dldr
```

## 🚀 Usage

The default module will batch calls to your provided `loadFn` witin the current tick.

Under the hood we schedule a function with
[`queueMicrotask`](https://developer.mozilla.org/en-US/docs/Web/API/queueMicrotask). That then calls
your `loadFn` with the unique keys that have been requested.

```ts
import { load } from 'dldr';

// ⬇️ define some arbitary load method that accepts a single argument array of keys
const getPosts = (keys) => sql`SELECT id, name FROM posts WHERE id IN (${keys})`;

// .. for convenience, you could bind
const loadPost = load.bind(null, getPosts);

// ⬇️ demo some collection that is built up over time.
const posts = [
	load(getPosts, '123'),
	loadPost('123'), // functionally equivalent to the above
	load(getPosts, '456'),
];

// ...

posts.push(load(getPosts, '789'));

// ⬇️ batch the load calls, and wait for them to resolve
const loaded = await Promise.all(posts);

expect(getPosts).toHaveBeenCalledWith(['123', '456', '789']);
expect(loaded).toEqual([
	{ id: '123', name: '123' },
	{ id: '123', name: '123' },
	{ id: '456', name: '456' },
	{ id: '789', name: '789' },
]);
```

<details>

<summary>GraphQL Resolver Example</summary>

```ts
import { load } from 'dldr';
import { buildSchema, graphql } from 'graphql';

const schema = buildSchema(`
    type Query {
        me(name: String!): String!
    }
`);

const operation = `{
    a: me(name: "John")
    b: me(name: "Jane")
}`;

const results = await graphql({
	schema,
	source: operation,
	contextValue: {
		getUser: load.bind(null, async (names) => {
			// Assume youre calling out to a db or something
			const result = names.map((name) => name);

			// lets pretend this is a promise
			return Promise.resolve(result);
		}),
	},
	rootValue: {
		me: ({ name }, ctx) => {
			return ctx.getUser(name);
		},
	},
});
```

</details>

### Caching

Once a key has been loaded, it will be cached for all future calls.

```ts
import { load } from 'dldr/cache';
import { getPosts } from './example';

// operates the same as the above, but will cache the results of the load method

const cache = new Map();
const loadPost = load.bind(null, getPosts, cache);
// note; cache is optional, and will be created if not provided

const posts = Promise.all([
	load(getPosts, cache, '123'),
	loadPost('123'), // will be cached, and functionally equivalent to the above
	loadPost('456'),
]);

expect(getPosts).toHaveBeenCalledTimes(1);
expect(getPosts).toHaveBeenCalledWith(['123', '456']);
expect(loaded).toEqual([
	{ id: '123', name: '123' },
	{ id: '123', name: '123' },
	{ id: '456', name: '456' },
]);

// ⬇️ the cache will be used for subsequent calls
const post = await loadPost('123');

expect(getPosts).toHaveBeenCalledTimes(1); // still once
expect(post).toEqual({ id: '123', name: '123' });
```

### API

#### Module: `dldr`

The main entry point to start batching your calls.

<!-- prettier-ignore-start -->

```ts
function load<T>(
	loadFn: (keys: string[]) => Promise<(T | Error)[]>,
	key: string,
	identityKey?: string,
): Promise<T>;
```

<!-- prettier-ignore-end -->

> **Note** Might be worth calling `.bind` if you dont want to pass your loader everywhere.
>
> ```js
> const userLoader = load.bind(null, getUsers);
>
> await userLoader('123');
> ```

#### Module: `dldr/cache`

A submodule that will cache the results of your `loadFn` between ticks.

```ts
function load<T>(
	loadFn: (keys: string[]) => Promise<(T | Error)[]>,
	cache: MapLike<string, T> | undefined,
	key: string,
	identityKey?: string,
): Promise<T>;
```

> A default `Map` based `cache` will be used if you dont provide one.

**_Self managed cache_**

We explicitly do not handle mutations, so if you wish to retrieve fresh entries, or have a primed
cache we recommend you do so yourself. All we require is a `Map` like object.

Commonly an LRU cache is used, we recommend [`tmp-cache`](https://github.com/lukeed/tmp-cache).

<details>

<summary>Example</summary>

```ts
import LRU from 'tmp-cache';
import { load } from 'dldr/cache';

const loadUser = load.bind(null, getUsers, new LRU(100));
```

</details>

## 💨 Benchmark

- **single** a single key.
- **unique** a handful of distinct keys.
- **duplicates** a handful of keys, each requested twice.
- **many** hundreds of distinct keys in a single tick.

<!-- BEGIN BENCHMARK -->

```
✔ single      2,727,542 ops/sec
✔ unique      1,600,868 ops/sec
✔ duplicates  1,400,603 ops/sec
✔ many           12,903 ops/sec
```

<details><summary>All candidates</summary>

```diff
single
+ ✔ dldr                   2,727,542 ops/sec
  ✔ dldr/cache             2,365,959 ops/sec  1.15x
  ✔ dataloader (no cache)  2,376,787 ops/sec  1.15x
  ✔ dataloader (cache)     2,143,312 ops/sec  1.27x

unique
+ ✔ dldr                   1,600,868 ops/sec
  ✔ dldr/cache             1,252,579 ops/sec  1.28x
  ✔ dataloader (no cache)  1,112,460 ops/sec  1.44x
  ✔ dataloader (cache)     1,058,287 ops/sec  1.51x

duplicates
+ ✔ dldr                   1,400,603 ops/sec
  ✔ dldr/cache             1,225,466 ops/sec  1.14x
  ✔ dataloader (no cache)    966,663 ops/sec  1.45x
  ✔ dataloader (cache)       825,609 ops/sec  1.70x

many
  ✔ dldr                   12,903 ops/sec
  ✔ dldr/cache              3,924 ops/sec  3.29x
+ ✔ dataloader (no cache)  49,537 ops/sec  0.26x
  ✔ dataloader (cache)     25,931 ops/sec  0.50x
```

</details>
<!-- END BENCHMARK -->

## License

MIT © [Marais Rossouw](https://marais.io)

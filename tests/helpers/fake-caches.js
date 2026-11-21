// The browser's Cache Storage, kept in memory, for tests.
export function fakeCaches() {
  const stores = new Map();
  const url = (r) => (typeof r === 'string' ? r : r.url);
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      match: async (r) => m.get(url(r))?.clone(),
      put: async (r, res) => { m.set(url(r), res); },
      delete: async (r) => m.delete(url(r)),
      keys: async () => [...m.keys()].map((u) => ({ url: u })),
    };
  };
  return {
    open,
    match: async (r) => { for (const m of stores.values()) if (m.has(url(r))) return m.get(url(r)).clone(); return undefined; },
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    stores,
  };
}

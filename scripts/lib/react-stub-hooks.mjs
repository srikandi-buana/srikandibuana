// Hook resolusi ESM: memetakan 'react' (termasuk dari parent data: URL yang
// ditolak resolver bawaan Node dengan ERR_UNSUPPORTED_RESOLVE_REQUEST) ke stub.
const targets = {
  react: new URL("./react-stub.mjs", import.meta.url).href,
  "react/jsx-runtime": new URL("./react-jsx-stub.mjs", import.meta.url).href,
  "react/jsx-dev-runtime": new URL("./react-jsx-stub.mjs", import.meta.url).href,
};

export async function resolve(specifier, context, nextResolve) {
  const url = targets[specifier];
  if (url) {
    return { shortCircuit: true, url };
  }
  return nextResolve(specifier, context);
}

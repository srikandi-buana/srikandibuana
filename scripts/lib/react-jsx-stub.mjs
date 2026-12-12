// Stub react/jsx-runtime untuk harness uji non-UI (transformasi JSX otomatis).
export const Fragment = Symbol.for("react.fragment");
export const jsx = () => null;
export const jsxs = () => null;
export const jsxDEV = () => null;

const api = { Fragment, jsx, jsxs, jsxDEV };
export default api;

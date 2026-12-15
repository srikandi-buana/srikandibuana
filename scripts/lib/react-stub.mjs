// Stub React ringan untuk harness uji non-UI: hanya API yang disentuh kode sisi
// server (contoh: cache dari src/lib/identity.ts) beserta cadangan umum agar
// impor tersisa tetap terlayani tanpa menarik React penuh.
const passthrough = (fn) => fn;

export const cache = passthrough;
export const useState = (initial) => [
  typeof initial === "function" ? initial() : initial,
  () => {},
];
export const useEffect = () => {};
export const useLayoutEffect = () => {};
export const useRef = (initial) => ({ current: initial });
export const useMemo = (fn) => fn();
export const useCallback = (fn) => fn;
export const useContext = (ctx) => ctx?._currentValue;
export const useId = () => "react-stub-id";
export const createElement = () => null;
export const Fragment = Symbol.for("react.fragment");

const api = {
  cache,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
  useContext,
  useId,
  createElement,
  Fragment,
};
export default api;

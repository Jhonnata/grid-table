import {IMenuItem} from '../models/menu-item.model';

function getDocumentRoot(): Document | undefined {
  return typeof document === 'undefined' ? undefined : document;
}


export const StringMod = {
  trim(string: string): string {
    return string.replace(/\s/, '');
  },
  listenerName(name: string): string {
    return `_${name}Handler`;
  },
  removeDots(name: string): string {
    return name.replace(/\./g, '');
  }
}

export const GetSelector = {

  find(selector: string, element?: ParentNode): HTMLElement [] {
    const root = element ?? getDocumentRoot()?.documentElement;
    return root ? root.querySelectorAll(selector) as unknown as HTMLElement[] : [];
  },
  findOne(selector: string, element?: ParentNode): HTMLElement {
    const root = element ?? getDocumentRoot()?.documentElement;
    return root?.querySelector(selector) as HTMLElement;
  }
}

export function navItemsReducer(items: IMenuItem[]): IMenuItem[] {
  return items.map(nav => {
    const item: IMenuItem = {
      ...nav,
      guid: uuid(4)
    };
    if (item.items) {
      item.items = navItemsReducer(nav.items);
    }
    return item;
  });
}

export function uuid(parts: number): string {
  const stringArr: string[] = [];
  for (let i = 0; i < parts; i++) {
    const S4 = (((1 + Math.random()) * 0x10000) | 0).toString(16).substring(1);
    stringArr.push(S4);
  }
  return stringArr.join('-');
}

export function setRangeValue(range: any, bubble: any, preffix: any, suffix: any) {
  const val = range.value;
  const min = range.min ? range.min : 0;
  const max = range.max ? range.max : 100;
  const newVal = Number(((val - min) * 100) / (max - min));
  bubble.textContent = `${preffix}${val}${suffix}`;
  bubble.style.left = `calc(${newVal}% + (${8 - newVal * 0.15}px))`;
}

export function stickNavCheckbox() {
  const root = document.getElementById("root");
  if (root) {
    root.classList.toggle("mn--sticky");
  } else {
    console.error('Elemento "root" não encontrado no DOM');
  }
}

export function updateColorScheme(element: HTMLElement) {
  const currentScheme = document.documentElement.getAttribute("data-scheme");
  const color = element.getAttribute('data-color');
  if (color == currentScheme) {
    element.classList.add("active");
  }
  if (color) {
    element.setAttribute('data-scheme', color);
    element.parentNode?.querySelector(".active")?.classList.remove("active");
    element.classList.add("active");
  }
}

export function profileWidgetCheckbox() {
  const mainNavProfile = document.querySelector("#_dm-mainnavProfile");
  if (mainNavProfile) {
    mainNavProfile.classList.toggle("ngt-hide");
  }
}


export function extend(...args: any) {
  let target = args[0] || {}
  let i = 1
  let deep = false
  let clone
  if (typeof target === 'boolean') {
    deep = target
    target = args[i] || {}
    i++
  }
  if (typeof target !== 'object' && typeof target !== 'function') {
    target = {}
  }
  for (; i < args.length; i++) {
    const options = args[i]
    if (typeof options === 'undefined' || options === null) {
      continue
    }
    for (const name in options) {
      const copy = options[name]
      if (name === '__proto__' || target === copy) {
        continue
      }
      const copyIsArray = Array.isArray(copy);
      if (deep && copy && (isObject(copy) || copyIsArray)) {
        const src = target[name]

        if (copyIsArray && Array.isArray(src)) {
          if (src.every(it => !isObject(it) && !Array.isArray(it))) {
            target[name] = copy
            continue
          }
        }
        if (copyIsArray && !Array.isArray(src)) {
          clone = []
        } else if (!copyIsArray && !isObject(src)) {
          clone = {}
        } else {
          clone = src
        }
        target[name] = extend(deep, clone, copy)
      } else if (copy !== undefined) {
        target[name] = copy
      }
    }
  }
  return target
}

export function isObject(obj: any) {
  if (typeof obj !== 'object' || obj === null) {
    return false
  }
  let proto = obj
  while (Object.getPrototypeOf(proto) !== null) {
    proto = Object.getPrototypeOf(proto)
  }
  return Object.getPrototypeOf(obj) === proto
}

export function getValueInRange(value: number, max: number, min = 0): number {
  return Math.max(Math.min(value, max), min);
}

export function isString(value: any): value is string {
  return typeof value === 'string';
}

export function toInteger(value: any): number {
  return parseInt(`${value}`, 10);
}

export function isNumber(value: any): value is number {
  return !isNaN(toInteger(value));
}

export function isInteger(value: any): value is number {
  return typeof value === 'number' && isFinite(value) && Math.floor(value) === value;
}

export function isDefined(value: any): boolean {
  return value !== undefined && value !== null;
}

export function isPromise<T>(v: any): v is Promise<T> {
  return v && v.then;
}

export function padNumber(value: number) {
  if (isNumber(value)) {
    return `0${value}`.slice(-2);
  } else {
    return '';
  }
}

export function regExpEscape(text: string) {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
}

export function hasClassName(element: any, className: string): boolean {
  return (
    element && element.className && element.className.split && element.className.split(/\s+/).indexOf(className) >= 0
  );
}

export function closest(element: HTMLElement, selector?: string): HTMLElement | null {
  if (!selector) {
    return null;
  }
  if (typeof element.closest === 'undefined') {
    return null;
  }
  return element.closest(selector);
}

export function removeAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function clearObject(obj: ArrayLike<unknown> | { [s: string]: unknown; }) {
  if (obj) {
    return Object.entries(obj).reduce((a, [k, v]) => (v == null || v === '' ? a : {
      ...a,
      [k]: v
    }), {});
  }
  return obj;
}


export function stringify(value: any) {
  let result;
  switch (typeof value) {
    case 'string':
    case 'number':
      result = `${value}`;
      break;
    case 'object':
      result = value === null ? '' : value.toString();
      break;
    case 'undefined':
      result = '';
      break;
    default:
      result = value.toString();
      break;
  }
  return result;
}

/**
 * version 0.1
 * @param amount
 */
export function getCurrencyFormatted(amount: number | null): any {
  // @ts-ignore
  Intl.NumberFormat.prototype.formatWithSign = function (value: number) {
    const y = this.format(value);
    return value < 0 ? y.replace('-R$', 'R$ -') : y;
  };
  // @ts-ignore
  return new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'}).formatWithSign(amount);
}

export function scrollToTop(scrollDuration: number) {
  const cosParameter = window.scrollY / 2;
  let scrollCount = 0;
  let oldTimestamp = performance.now();

  function step(newTimestamp: any) {
    scrollCount += Math.PI / (scrollDuration / (newTimestamp - oldTimestamp));
    if (scrollCount >= Math.PI) {
      window.scrollTo(0, 0);
    }
    if (window.scrollY === 0) {
      return;
    }
    window.scrollTo(0, Math.round(cosParameter + cosParameter * Math.cos(scrollCount)));
    oldTimestamp = newTimestamp;
    window.requestAnimationFrame(step);
  }

  window.requestAnimationFrame(step);
}

/**
 * version 0.1
 * @param amount
 */
export function getFormattedAmount(amount: number | null): any {
  // @ts-ignore
  Intl.NumberFormat.prototype.formatWithSign = function (value: number) {
    const y = this.format(value);
    return value < 0 ? y.replace('-R$', 'R$ -') : y;
  };
  // @ts-ignore
  return new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'}).formatWithSign(amount);
}


/**
 * version 0.1
 * @param value
 */
export function parseNumeric(value: any) {
  if (value == null || value === '') {
    return 0;
  }

  if (typeof value === 'number') {
    return value;
  }
  const stringValue = String(value);
  const numericValue = parseFloat(stringValue.replace(/[^0-9.-]+/g, ''));
  if (isNaN(numericValue)) {
    return 0;
  }
  return numericValue;
}

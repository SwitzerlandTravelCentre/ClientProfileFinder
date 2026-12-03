type StorageArea = "localStorage" | "sessionStorage";

export function readStored(area: StorageArea, key: string) {
  try {
    return window[area].getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(area: StorageArea, key: string, value: string) {
  try {
    window[area].setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeStored(area: StorageArea, key: string) {
  try {
    window[area].removeItem(key);
  } catch {
    // Cleanup is best effort. It must not hide a successful server write.
  }
}

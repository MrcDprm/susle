// Site verisi saklamayı engelleyen tarayıcılarda localStorage'a erişmek bile hata fırlatır.
// Okuma boş döner, yazma sessizce atlanır; sayfa çalışmaya devam eder.
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Tercih yalnızca bu ziyarette geçerli olur.
  }
}

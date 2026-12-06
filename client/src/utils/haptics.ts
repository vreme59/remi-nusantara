class HapticsEngine {
  public enabled = true;

  private vibrate(pattern: number | number[]): void {
    if (!this.enabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore if vibration blocked
    }
  }

  tap(): void {
    this.vibrate(8);
  }

  snap(): void {
    this.vibrate(10);
  }

  discard(): void {
    this.vibrate(20);
  }

  pure(): void {
    this.vibrate([15, 30, 20]);
  }

  win(): void {
    this.vibrate([20, 40, 30, 40, 50]);
  }

  error(): void {
    this.vibrate([30, 40, 30]);
  }
}

export const Haptics = new HapticsEngine();

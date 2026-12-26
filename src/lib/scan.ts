import { Capacitor, registerPlugin } from '@capacitor/core';

/** Called by name, because the package's own script brings a large web scanner along that the phone app never uses */
const Scanner = registerPlugin<{ scanBarcode(o: Record<string, unknown>): Promise<{ ScanResult: string }> }>('CapacitorBarcodeScanner');
const EAN_13 = 9;
export const canScan = () => Capacitor.isNativePlatform();

/** Opens the camera on the barcode of a book. Empty if the reader closed it. */
export async function scan(): Promise<{ code: string } | { problem: 'camera' | 'other' } | null> {
  try {
    const { ScanResult } = await Scanner.scanBarcode({ hint: EAN_13, scanInstructions: 'Point at the barcode on the back cover', scanButton: false, scanText: ' ', cameraDirection: 1, scanOrientation: 3, vibrateOnScan: true, cancelButtonAccessibilityLabel: 'Close', torchButtonOnAccessibilityLabel: 'Turn off the light', torchButtonOffAccessibilityLabel: 'Turn on the light' });
    return { code: ScanResult };
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    return code.endsWith('0006') ? null : { problem: code.endsWith('0007') ? 'camera' : 'other' };
  }
}

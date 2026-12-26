import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = { appId: 'app.bookwormguide', appName: 'The Bookworm Guide', webDir: 'dist', backgroundColor: '#1a0a33', plugins: { LocalNotifications: { presentationOptions: ['banner', 'list', 'sound'] } } };
export default config;

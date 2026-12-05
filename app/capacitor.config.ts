import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.hybridman.muscles',
  appName: 'Hybridman',
  webDir: 'dist',
  backgroundColor: '#0C0D0E',
  android: { backgroundColor: '#0C0D0E' },
  plugins: {
    SystemBars: { style: 'DARK', insetsHandling: 'native' },
    LocalNotifications: { smallIcon: 'ic_stat_hybridman', iconColor: '#E0FBAC' },
  },
}

export default config

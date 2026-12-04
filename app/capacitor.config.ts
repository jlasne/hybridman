import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.hybridman.muscles',
  appName: 'Hybridman',
  webDir: 'dist',
  backgroundColor: '#000000',
  android: { backgroundColor: '#000000' },
  plugins: {
    SystemBars: { style: 'DARK', insetsHandling: 'native' },
    LocalNotifications: { smallIcon: 'ic_stat_hybridman', iconColor: '#E0FBAC' },
  },
}

export default config

package app.hybridman.muscles;

import android.app.Application;
import sh.reception.Reception;
import sh.reception.ReceptionColor;

public class HybridmanApp extends Application {

    @Override
    public void onCreate() {
        super.onCreate();
        // Reception support chat. Docs for changes: https://reception.sh/llms.txt
        Reception.configure(this, "app_K02zF9sdxRuqmjkWQzdUdm");

        // Match the chat to the app's design system (src/styles.css). The app is always dark.
        Reception.Appearance a = Reception.getAppearance();
        a.setAccentColor(ReceptionColor.argb(0xFFE0FBAC, 0xFFE0FBAC)); // --lime
        a.setOnAccentColor(ReceptionColor.argb(0xFF000000, 0xFF000000)); // --black, text on lime buttons
        a.setChatBackground(ReceptionColor.argb(0xFF000000, 0xFF000000)); // --black, app background
        a.setIncomingBackground(ReceptionColor.argb(0xFF1E1E1E, 0xFF1E1E1E)); // --gray-900, card surface
        a.setIncomingForeground(ReceptionColor.argb(0xFFFFFFFF, 0xFFFFFFFF)); // --white
        a.setPreferredColorScheme(Reception.ColorScheme.DARK);
        Reception.setNotificationSmallIcon(R.drawable.ic_stat_hybridman);
    }
}

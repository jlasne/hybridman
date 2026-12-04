package app.hybridman.muscles;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import kotlin.Unit;
import kotlin.jvm.functions.Function1;
import sh.reception.Reception;

/** Bridge from the web app to the Reception support chat (configured in HybridmanApp). */
@CapacitorPlugin(name = "Reception")
public class ReceptionPlugin extends Plugin {

    private int unread = 0;

    private final Function1<Integer, Unit> unreadListener = count -> {
        unread = count;
        JSObject ret = new JSObject();
        ret.put("count", count);
        notifyListeners("unread", ret, true);
        return Unit.INSTANCE;
    };

    @Override
    public void load() {
        getActivity().runOnUiThread(() -> Reception.addUnreadCountListener(unreadListener));
    }

    @Override
    protected void handleOnDestroy() {
        Reception.removeUnreadCountListener(unreadListener);
    }

    @PluginMethod
    public void openChat(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            Reception.openChat();
            call.resolve();
        });
    }

    @PluginMethod
    public void getUnreadCount(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("count", unread);
        call.resolve(ret);
    }

    /** A name entered in onboarding, without an account: no user ID. */
    @PluginMethod
    public void identify(PluginCall call) {
        String name = call.getString("name");
        getActivity().runOnUiThread(() -> {
            Reception.identify(null, name == null || name.isEmpty() ? null : name, null);
            call.resolve();
        });
    }

    /** The complete set of user details, replacing the previous one. */
    @PluginMethod
    public void setMetadata(PluginCall call) {
        JSObject obj = call.getObject("metadata", new JSObject());
        Map<String, String> map = new HashMap<>();
        Iterator<String> keys = obj.keys();
        while (keys.hasNext()) {
            String k = keys.next();
            String v = obj.getString(k);
            if (v != null) map.put(k, v);
        }
        getActivity().runOnUiThread(() -> {
            Reception.setMetadata(map);
            call.resolve();
        });
    }

    /** After the app's own notification permission flow; never asks for permission. */
    @PluginMethod
    public void registerForPushIfAuthorized(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            Reception.registerForPushIfAuthorized();
            call.resolve();
        });
    }
}
